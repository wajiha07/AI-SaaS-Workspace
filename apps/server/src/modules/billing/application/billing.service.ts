import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PLAN_LIMITS } from '@ai-workspace/shared';
import Stripe from 'stripe';
import { PrismaService } from '../../../prisma/prisma.service';
import { effectivePlan } from '../../../common/plan/effective-plan.util';
import { NotificationsService } from '../../notifications/application/notifications.service';
import {
  fromUnix,
  idOf,
  isStaleInvoiceStatus,
  mapInvoiceStatus,
  mapSubscriptionStatus,
  paymentStatusFor,
} from './stripe-mapping';
import { tokensUsedThisPeriod } from '../../../common/utils/usage-period.util';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private stripe: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {
    const key = this.config.get<string>('stripe.secretKey');
    if (key) {
      this.stripe = new Stripe(key);
    }
  }

  private requireStripe(): Stripe {
    if (!this.stripe) {
      throw new ServiceUnavailableException(
        'Stripe is not configured. Set STRIPE_SECRET_KEY to enable billing.',
      );
    }
    return this.stripe;
  }

  async getSubscription(workspaceId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { workspaceId } });
    if (!sub) throw new NotFoundException('Subscription not found');
    return sub;
  }

  listInvoices(workspaceId: string) {
    return this.prisma.invoice.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  listPayments(workspaceId: string) {
    return this.prisma.payment.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async usage(workspaceId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: { subscription: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    const plan = effectivePlan(workspace);
    const limits = PLAN_LIMITS[plan];
    const finite = (value: number) => (Number.isFinite(value) ? value : null);
    const [members, projects] = await Promise.all([
      this.prisma.workspaceMember.count({ where: { workspaceId } }),
      this.prisma.project.count({ where: { workspaceId, deletedAt: null } }),
    ]);
    return {
      plan,
      members,
      projects,
      /** null means unlimited */
      limits: {
        members: finite(limits.members),
        projects: finite(limits.projects),
        aiTokensPerMonth: finite(limits.aiTokensPerMonth),
        storageBytes: finite(limits.storageMb * 1024 * 1024),
      },
      storageUsedBytes: workspace.storageUsedBytes.toString(),
      aiTokensUsedMonth: tokensUsedThisPeriod(workspace).toString(),
      usagePeriodStart: workspace.usagePeriodStart,
      stripeConfigured: Boolean(this.stripe),
    };
  }

  async createCheckoutSession(workspaceId: string, userId: string, plan: 'PRO' | 'ENTERPRISE') {
    const stripe = this.requireStripe();
    const priceId =
      plan === 'PRO'
        ? this.config.get<string>('stripe.pricePro')
        : this.config.get<string>('stripe.priceEnterprise');
    if (!priceId) {
      throw new BadRequestException(`Missing Stripe price id for ${plan}`);
    }

    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: { subscription: true, owner: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    // Checkout always creates a new subscription, which would bill the customer twice.
    const current = workspace.subscription;
    if (current?.stripeSubscriptionId && current.status !== 'CANCELED') {
      throw new BadRequestException(
        'This workspace already has a subscription. Change the plan in the customer portal',
      );
    }

    let customerId = workspace.subscription?.stripeCustomerId ?? null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: workspace.owner.email,
        name: workspace.name,
        metadata: { workspaceId, userId },
      });
      customerId = customer.id;
      await this.prisma.subscription.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          plan: 'FREE',
          status: 'ACTIVE',
          stripeCustomerId: customerId,
          seats: 1,
        },
        update: { stripeCustomerId: customerId },
      });
    }

    const appUrl = this.config.get<string>('appUrl') ?? 'http://localhost:3001';
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/settings/billing?checkout=success`,
      cancel_url: `${appUrl}/settings/billing?checkout=cancel`,
      metadata: { workspaceId, plan },
      subscription_data: { metadata: { workspaceId, plan } },
    });

    return { url: session.url, sessionId: session.id };
  }

  async createPortalSession(workspaceId: string) {
    const stripe = this.requireStripe();
    const sub = await this.prisma.subscription.findUnique({ where: { workspaceId } });
    if (!sub?.stripeCustomerId) {
      throw new BadRequestException('No Stripe customer for this workspace');
    }
    const appUrl = this.config.get<string>('appUrl') ?? 'http://localhost:3001';
    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${appUrl}/settings/billing`,
    });
    return { url: session.url };
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    const stripe = this.requireStripe();
    const secret = this.config.get<string>('stripe.webhookSecret');
    if (!secret) {
      throw new ServiceUnavailableException('STRIPE_WEBHOOK_SECRET is not set');
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid signature';
      throw new BadRequestException(message);
    }

    const existing = await this.prisma.stripeWebhookEvent.findUnique({
      where: { eventId: event.id },
    });
    if (existing?.processedAt) {
      return { received: true, duplicate: true };
    }

    await this.prisma.stripeWebhookEvent.upsert({
      where: { eventId: event.id },
      create: {
        eventId: event.id,
        type: event.type,
        payload: event as unknown as object,
      },
      update: { type: event.type, payload: event as unknown as object },
    });

    try {
      switch (event.type) {
        case 'checkout.session.completed':
          await this.onCheckoutCompleted(event.data.object);
          break;
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted':
          await this.onSubscriptionChanged(event.type, event.data.object);
          break;
        case 'invoice.created':
        case 'invoice.updated':
        case 'invoice.finalized':
        case 'invoice.paid':
        case 'invoice.payment_failed':
        case 'invoice.voided':
        case 'invoice.marked_uncollectible':
          await this.onInvoice(event.type, event.data.object);
          break;
        default:
          this.logger.debug(`Unhandled Stripe event ${event.type}`);
      }

      await this.prisma.stripeWebhookEvent.update({
        where: { eventId: event.id },
        data: { processedAt: new Date() },
      });
    } catch (err) {
      this.logger.error(`Webhook processing failed: ${String(err)}`);
      throw err;
    }

    return { received: true };
  }

  private async onCheckoutCompleted(session: Stripe.Checkout.Session) {
    const workspaceId = session.metadata?.workspaceId;
    const plan = (session.metadata?.plan as 'PRO' | 'ENTERPRISE' | undefined) ?? 'PRO';
    if (!workspaceId || !session.subscription) return;

    const data = {
      plan,
      status: 'ACTIVE' as const,
      stripeCustomerId: idOf(session.customer),
      stripeSubscriptionId: idOf(session.subscription),
    };
    await this.prisma.subscription.upsert({
      where: { workspaceId },
      create: { workspaceId, ...data, seats: 10 },
      update: data,
    });
    await this.notifyOwner(workspaceId, `Your workspace is now on the ${plan} plan`);
  }

  private async onSubscriptionChanged(type: string, subscription: Stripe.Subscription) {
    const workspaceId = subscription.metadata?.workspaceId;
    if (!workspaceId) return;

    const deleted = type === 'customer.subscription.deleted';
    const item = subscription.items.data[0];
    const plan = deleted ? 'FREE' : this.planForPrice(item?.price.id);
    await this.prisma.subscription.updateMany({
      where: { workspaceId },
      data: {
        // Plan changes made in the customer portal only show up as a new price.
        ...(plan ? { plan } : {}),
        status: deleted ? 'CANCELED' : mapSubscriptionStatus(subscription.status),
        stripeSubscriptionId: subscription.id,
        stripePriceId: item?.price.id,
        currentPeriodStart: fromUnix(item?.current_period_start),
        currentPeriodEnd: fromUnix(item?.current_period_end),
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        canceledAt: fromUnix(subscription.canceled_at),
      },
    });
    if (deleted) {
      await this.notifyOwner(workspaceId, 'Your subscription ended. The workspace is on the FREE plan');
    }
  }

  private async onInvoice(type: string, invoice: Stripe.Invoice) {
    const workspaceId = await this.workspaceForInvoice(invoice);
    if (!workspaceId) {
      this.logger.warn(`No workspace found for Stripe invoice ${invoice.id}`);
      return;
    }

    const status = mapInvoiceStatus(invoice.status);
    const stored = await this.prisma.invoice.findUnique({
      where: { stripeInvoiceId: invoice.id },
      select: { status: true },
    });
    if (!stored || !isStaleInvoiceStatus(stored.status, status)) {
      const data = {
        number: invoice.number,
        amountDueCents: invoice.amount_due,
        amountPaidCents: invoice.amount_paid,
        currency: invoice.currency,
        status,
        hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
        pdfUrl: invoice.invoice_pdf ?? null,
        periodStart: fromUnix(invoice.period_start),
        periodEnd: fromUnix(invoice.period_end),
        dueAt: fromUnix(invoice.due_date),
        paidAt: fromUnix(invoice.status_transitions.paid_at),
      };
      await this.prisma.invoice.upsert({
        where: { stripeInvoiceId: invoice.id },
        create: { workspaceId, stripeInvoiceId: invoice.id, ...data },
        update: data,
      });
    }

    const paymentStatus = paymentStatusFor(type, invoice);
    if (paymentStatus) await this.recordPayment(workspaceId, invoice, paymentStatus);
  }

  /** One payment row per invoice: a retry that succeeds replaces the earlier failure. */
  private async recordPayment(
    workspaceId: string,
    invoice: Stripe.Invoice,
    status: 'SUCCEEDED' | 'FAILED' | 'PENDING' | 'REFUNDED',
  ) {
    const existing = await this.prisma.payment.findUnique({
      where: { stripePaymentId: invoice.id },
      select: { status: true },
    });
    if (existing?.status === 'SUCCEEDED') return;

    const data = {
      amountCents: status === 'SUCCEEDED' ? invoice.amount_paid : invoice.amount_due,
      currency: invoice.currency,
      status,
      description: invoice.number ? `Invoice ${invoice.number}` : 'Subscription',
      receiptUrl: invoice.hosted_invoice_url ?? null,
      paidAt: status === 'SUCCEEDED' ? fromUnix(invoice.status_transitions.paid_at) : null,
    };
    await this.prisma.payment.upsert({
      where: { stripePaymentId: invoice.id },
      create: { workspaceId, stripePaymentId: invoice.id, ...data },
      update: data,
    });
    if (status === 'FAILED') {
      await this.notifyOwner(workspaceId, 'A subscription payment failed. Update your card');
    }
  }

  private async workspaceForInvoice(invoice: Stripe.Invoice): Promise<string | null> {
    const customerId = idOf(invoice.customer);
    if (customerId) {
      const sub = await this.prisma.subscription.findUnique({
        where: { stripeCustomerId: customerId },
        select: { workspaceId: true },
      });
      if (sub) return sub.workspaceId;
    }
    return invoice.parent?.subscription_details?.metadata?.workspaceId ?? null;
  }

  private planForPrice(priceId: string | undefined): 'PRO' | 'ENTERPRISE' | null {
    if (!priceId) return null;
    if (priceId === this.config.get<string>('stripe.pricePro')) return 'PRO';
    if (priceId === this.config.get<string>('stripe.priceEnterprise')) return 'ENTERPRISE';
    return null;
  }

  private async notifyOwner(workspaceId: string, title: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { ownerId: true },
    });
    if (!workspace) return;
    await this.notifications.notify({
      userId: workspace.ownerId,
      workspaceId,
      type: 'BILLING',
      title,
      href: '/settings/billing',
      email: true,
    });
  }
}
