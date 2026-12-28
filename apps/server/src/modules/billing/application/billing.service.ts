import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private stripe: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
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
    return {
      plan: workspace.subscription?.plan ?? 'FREE',
      storageUsedBytes: workspace.storageUsedBytes.toString(),
      aiTokensUsedMonth: workspace.aiTokensUsedMonth.toString(),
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
        case 'checkout.session.completed': {
          const session = event.data.object as Stripe.Checkout.Session;
          const workspaceId = session.metadata?.workspaceId;
          const plan = (session.metadata?.plan as 'PRO' | 'ENTERPRISE' | undefined) ?? 'PRO';
          if (workspaceId && session.subscription) {
            await this.prisma.subscription.upsert({
              where: { workspaceId },
              create: {
                workspaceId,
                plan,
                status: 'ACTIVE',
                stripeCustomerId: String(session.customer ?? ''),
                stripeSubscriptionId: String(session.subscription),
                seats: 10,
              },
              update: {
                plan,
                status: 'ACTIVE',
                stripeCustomerId: String(session.customer ?? ''),
                stripeSubscriptionId: String(session.subscription),
              },
            });
          }
          break;
        }
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted': {
          const subscription = event.data.object as Stripe.Subscription;
          const workspaceId = subscription.metadata?.workspaceId;
          if (workspaceId) {
            const status =
              subscription.status === 'active'
                ? 'ACTIVE'
                : subscription.status === 'past_due'
                  ? 'PAST_DUE'
                  : subscription.status === 'canceled'
                    ? 'CANCELED'
                    : 'INCOMPLETE';
            await this.prisma.subscription.updateMany({
              where: { workspaceId },
              data: {
                status,
                cancelAtPeriodEnd: subscription.cancel_at_period_end,
                canceledAt: subscription.canceled_at
                  ? new Date(subscription.canceled_at * 1000)
                  : null,
                stripeSubscriptionId: subscription.id,
              },
            });
            if (event.type === 'customer.subscription.deleted') {
              await this.prisma.subscription.updateMany({
                where: { workspaceId },
                data: { plan: 'FREE', status: 'CANCELED' },
              });
            }
          }
          break;
        }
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
}
