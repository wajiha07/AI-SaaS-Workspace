'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Input, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminWorkspacesPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const workspaces = useQuery({
    queryKey: ['admin-workspaces', page, q],
    queryFn: () => adminApi.workspaces({ page, pageSize: 20, q: q || undefined }),
  });

  const updatePlan = useMutation({
    mutationFn: ({ id, planOverride }: { id: string; planOverride: string | null }) =>
      adminApi.updateWorkspacePlan(id, planOverride),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-workspaces'] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Search workspace…"
          className="max-w-sm"
        />
        <p className="text-xs text-muted-foreground">{workspaces.data?.total ?? 0} workspaces</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/70 bg-card/70 shadow-soft">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="border-b border-border/70 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Workspace</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Usage</th>
              <th className="px-4 py-3 font-medium">Override</th>
            </tr>
          </thead>
          <tbody>
            {workspaces.isLoading && (
              <tr>
                <td colSpan={5} className="p-4">
                  <Skeleton className="h-20 w-full" />
                </td>
              </tr>
            )}
            {(workspaces.data?.items ?? []).map((w) => (
              <tr key={w.id} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3">
                  <p className="font-medium">{w.name}</p>
                  <p className="text-xs text-muted-foreground">
                    /{w.slug} · {w._count.members} members · {w._count.projects} projects
                  </p>
                </td>
                <td className="px-4 py-3 text-xs">
                  <p>{w.owner.name}</p>
                  <p className="text-muted-foreground">{w.owner.email}</p>
                </td>
                <td className="px-4 py-3">
                  <Badge>{w.effectivePlan}</Badge>
                  {w.subscription && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      sub {w.subscription.plan}/{w.subscription.status}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {Number(w.aiTokensUsedMonth).toLocaleString()} tokens
                </td>
                <td className="px-4 py-3">
                  <select
                    className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                    value={w.planOverride ?? ''}
                    disabled={updatePlan.isPending}
                    onChange={(e) =>
                      updatePlan.mutate({
                        id: w.id,
                        planOverride: e.target.value === '' ? null : e.target.value,
                      })
                    }
                  >
                    <option value="">(subscription)</option>
                    <option value="FREE">FREE</option>
                    <option value="PRO">PRO</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Previous
        </Button>
        <span className="text-xs text-muted-foreground">
          Page {workspaces.data?.page ?? page} / {workspaces.data?.totalPages ?? 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={(workspaces.data?.page ?? 1) >= (workspaces.data?.totalPages ?? 1)}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
