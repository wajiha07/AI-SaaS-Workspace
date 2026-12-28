'use client';

import { useQuery } from '@tanstack/react-query';
import { Badge, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminPaymentsPage() {
  const payments = useQuery({
    queryKey: ['admin-payments'],
    queryFn: () => adminApi.payments(1),
  });

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Stripe payment rows. Empty until Checkout / webhooks land in deployment polish.
      </p>
      <div className="overflow-x-auto rounded-xl border border-border/70 bg-card/70 shadow-soft">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border/70 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Workspace</th>
              <th className="px-4 py-3 font-medium">Amount</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">When</th>
            </tr>
          </thead>
          <tbody>
            {payments.isLoading && (
              <tr>
                <td colSpan={4} className="p-4">
                  <Skeleton className="h-16 w-full" />
                </td>
              </tr>
            )}
            {(payments.data?.items ?? []).map((p) => (
              <tr key={p.id} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3">{p.workspace.name}</td>
                <td className="px-4 py-3">
                  {(p.amountCents / 100).toFixed(2)} {p.currency.toUpperCase()}
                </td>
                <td className="px-4 py-3">
                  <Badge>{p.status}</Badge>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {new Date(p.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
            {!payments.isLoading && (payments.data?.items.length ?? 0) === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No payments recorded.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
