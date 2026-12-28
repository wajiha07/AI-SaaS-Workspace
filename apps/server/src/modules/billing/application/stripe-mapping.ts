import type { InvoiceStatus, PaymentStatus, SubscriptionStatus } from '@prisma/client';
import type Stripe from 'stripe';

export function mapSubscriptionStatus(status: string): SubscriptionStatus {
  switch (status) {
    case 'active':
      return 'ACTIVE';
    case 'trialing':
      return 'TRIALING';
    case 'past_due':
      return 'PAST_DUE';
    case 'canceled':
      return 'CANCELED';
    case 'unpaid':
      return 'UNPAID';
    default:
      return 'INCOMPLETE';
  }
}

export function mapInvoiceStatus(status: string | null): InvoiceStatus {
  switch (status) {
    case 'open':
      return 'OPEN';
    case 'paid':
      return 'PAID';
    case 'void':
      return 'VOID';
    case 'uncollectible':
      return 'UNCOLLECTIBLE';
    default:
      return 'DRAFT';
  }
}

const PROGRESS: Record<InvoiceStatus, number> = {
  DRAFT: 0,
  OPEN: 1,
  UNCOLLECTIBLE: 2,
  PAID: 3,
  VOID: 3,
};

/** Stripe does not guarantee event order; an older event must not undo a newer status. */
export function isStaleInvoiceStatus(stored: InvoiceStatus, incoming: InvoiceStatus): boolean {
  return PROGRESS[incoming] < PROGRESS[stored];
}

/** The payment outcome an invoice event represents, if any. */
export function paymentStatusFor(
  eventType: string,
  invoice: Pick<Stripe.Invoice, 'amount_paid'>,
): PaymentStatus | null {
  if (eventType === 'invoice.paid') return invoice.amount_paid > 0 ? 'SUCCEEDED' : null;
  if (eventType === 'invoice.payment_failed') return 'FAILED';
  return null;
}

export function fromUnix(seconds: number | null | undefined): Date | null {
  return seconds ? new Date(seconds * 1000) : null;
}

export function idOf(ref: string | { id: string } | null | undefined): string | null {
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id;
}
