import {
  fromUnix,
  idOf,
  isStaleInvoiceStatus,
  mapInvoiceStatus,
  mapSubscriptionStatus,
  paymentStatusFor,
} from './stripe-mapping';

describe('stripe mapping', () => {
  it('treats unknown statuses as not yet active', () => {
    expect(mapSubscriptionStatus('active')).toBe('ACTIVE');
    expect(mapSubscriptionStatus('incomplete_expired')).toBe('INCOMPLETE');
    expect(mapInvoiceStatus(null)).toBe('DRAFT');
  });

  it('does not let a late event undo a paid or void invoice', () => {
    expect(isStaleInvoiceStatus('PAID', 'OPEN')).toBe(true);
    expect(isStaleInvoiceStatus('VOID', 'DRAFT')).toBe(true);
    expect(isStaleInvoiceStatus('OPEN', 'PAID')).toBe(false);
    expect(isStaleInvoiceStatus('OPEN', 'OPEN')).toBe(false);
  });

  it('records a payment only when money moved or failed to', () => {
    expect(paymentStatusFor('invoice.paid', { amount_paid: 2900 })).toBe('SUCCEEDED');
    expect(paymentStatusFor('invoice.paid', { amount_paid: 0 })).toBeNull();
    expect(paymentStatusFor('invoice.payment_failed', { amount_paid: 0 })).toBe('FAILED');
    expect(paymentStatusFor('invoice.finalized', { amount_paid: 0 })).toBeNull();
  });

  it('reads ids and timestamps', () => {
    expect(idOf('cus_1')).toBe('cus_1');
    expect(idOf({ id: 'cus_2' })).toBe('cus_2');
    expect(idOf(null)).toBeNull();
    expect(fromUnix(1)).toEqual(new Date(1000));
    expect(fromUnix(null)).toBeNull();
  });
});
