'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { billingApi } from '@/lib/api';
import { ApiError } from '@/lib/api-client';

export default function BillingSettingsPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();

  const usage = useQuery({
    queryKey: ['usage', workspace?.id],
    queryFn: () => billingApi.usage(workspace!.id),
    enabled: Boolean(workspace?.id),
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
              <dt className="text-muted-foreground">AI tokens used</dt>
              <dd>{usage.data?.aiTokensUsedMonth}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Storage used (bytes)</dt>
              <dd>{usage.data?.storageUsedBytes}</dd>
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
    </div>
  );
}
