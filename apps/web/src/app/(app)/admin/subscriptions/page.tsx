'use client';

import { useQuery } from '@tanstack/react-query';
import { Badge, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminSubscriptionsPage() {
  const subs = useQuery({
    queryKey: ['admin-subscriptions'],
    queryFn: () => adminApi.subscriptions(1),
  });

  return (
    <div className="overflow-x-auto rounded-xl border border-border/70 bg-card/70 shadow-soft">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-border/70 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Workspace</th>
            <th className="px-4 py-3 font-medium">Plan</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Seats</th>
            <th className="px-4 py-3 font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {subs.isLoading && (
            <tr>
              <td colSpan={5} className="p-4">
                <Skeleton className="h-16 w-full" />
              </td>
            </tr>
          )}
          {(subs.data?.items ?? []).map((s) => (
            <tr key={s.id} className="border-b border-border/40 last:border-0">
              <td className="px-4 py-3">
                <p className="font-medium">{s.workspace.name}</p>
                <p className="text-xs text-muted-foreground">/{s.workspace.slug}</p>
              </td>
              <td className="px-4 py-3">
                <Badge>{s.plan}</Badge>
              </td>
              <td className="px-4 py-3 text-xs">{s.status}</td>
              <td className="px-4 py-3">{s.seats}</td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {new Date(s.updatedAt).toLocaleString()}
              </td>
            </tr>
          ))}
          {!subs.isLoading && (subs.data?.items.length ?? 0) === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                No subscriptions.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
