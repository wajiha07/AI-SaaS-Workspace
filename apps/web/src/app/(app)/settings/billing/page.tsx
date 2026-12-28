'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { billingApi } from '@/lib/api';
import { ApiError } from '@/lib/api-client';

function toMb(bytes: number) {
  return Math.round((bytes / 1024 / 1024) * 10) / 10;
}

function ofLimit(used: number, limit: number | null | undefined) {
  return `${used.toLocaleString()} of ${limit == null ? 'unlimited' : limit.toLocaleString()}`;
}

function money(cents: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);
}

export default function BillingSettingsPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();

  const usage = useQuery({
    queryKey: ['usage', workspace?.id],
    queryFn: () => billingApi.usage(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  // Only owners may see billing history.
  const isOwner = workspace?.role === 'OWNER';
  const invoices = useQuery({
    queryKey: ['invoices', workspace?.id],
    queryFn: () => billingApi.invoices(workspace!.id),
    enabled: Boolean(workspace?.id && isOwner),
  });
  const payments = useQuery({
    queryKey: ['payments', workspace?.id],
    queryFn: () => billingApi.payments(workspace!.id),
    enabled: Boolean(workspace?.id && isOwner),
  });

  const checkout = useMutation({
    mutationFn: (plan: 'PRO' | 'ENTERPRISE') => billingApi.checkout(workspace!.id, plan),
    onSuccess: (data) => {
      if (data.url) window.location.href = data.url;
    },
  });

  const portal = useMutation({
    mutationFn: () => billingApi.portal(workspace!.id),
    onSuccess: (data) => {
      if (data.url) window.location.href = data.url;
    },
  });

  const err =
    checkout.error instanceof ApiError
      ? checkout.error.message
      : portal.error instanceof ApiError
        ? portal.error.message
        : null;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur">
        <h2 className="text-lg font-semibold">Billing</h2>
        {usage.isLoading ? (
          <Skeleton className="mt-4 h-24 w-full" />
        ) : (
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Current plan</dt>
              <dd className="font-medium">{usage.data?.plan}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">AI tokens this month</dt>
              <dd>
                {ofLimit(Number(usage.data?.aiTokensUsedMonth ?? 0), usage.data?.limits.aiTokensPerMonth)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Storage (MB)</dt>
              <dd>
                {ofLimit(
                  toMb(Number(usage.data?.storageUsedBytes ?? 0)),
                  usage.data?.limits.storageBytes == null
                    ? null
                    : toMb(usage.data.limits.storageBytes),
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Members</dt>
              <dd>{ofLimit(usage.data?.members ?? 0, usage.data?.limits.members)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Projects</dt>
              <dd>{ofLimit(usage.data?.projects ?? 0, usage.data?.limits.projects)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Stripe</dt>
              <dd>{usage.data?.stripeConfigured ? 'Configured' : 'Not configured'}</dd>
            </div>
          </dl>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={checkout.isPending || usage.data?.plan === 'PRO'}
            onClick={() => checkout.mutate('PRO')}
          >
            Upgrade to Pro
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={checkout.isPending}
            onClick={() => checkout.mutate('ENTERPRISE')}
          >
            Enterprise
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={portal.isPending}
            onClick={() => portal.mutate()}
          >
            Customer portal
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void qc.invalidateQueries({ queryKey: ['usage', workspace?.id] })}
          >
            Refresh
          </Button>
        </div>
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
        <p className="mt-4 text-xs text-muted-foreground">
          Set STRIPE_SECRET_KEY + STRIPE_PRICE_PRO / STRIPE_PRICE_ENTERPRISE. Webhooks:
          POST /api/v1/webhooks/stripe
        </p>
      </div>

      {isOwner && (
        <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
          <h3 className="text-sm font-medium">Invoices</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {(invoices.data ?? []).map((i) => (
              <li key={i.id} className="flex justify-between gap-3">
                <span>
                  {i.hostedInvoiceUrl ? (
                    <a href={i.hostedInvoiceUrl} target="_blank" rel="noreferrer" className="underline">
                      {i.number ?? 'Invoice'}
                    </a>
                  ) : (
                    (i.number ?? 'Invoice')
                  )}{' '}
                  <span className="text-muted-foreground">
                    {new Date(i.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <span>
                  {money(i.amountDueCents, i.currency)} · {i.status}
                </span>
              </li>
            ))}
          </ul>
          {invoices.data?.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">No invoices yet</p>
          )}

          <h3 className="mt-6 text-sm font-medium">Payments</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {(payments.data ?? []).map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>
                  {p.description}{' '}
                  <span className="text-muted-foreground">
                    {new Date(p.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <span>
                  {money(p.amountCents, p.currency)} · {p.status}
                </span>
              </li>
            ))}
          </ul>
          {payments.data?.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">No payments yet</p>
          )}
        </div>
      )}
    </div>
  );
}
