'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminLogsPage() {
  const [page, setPage] = useState(1);
  const logs = useQuery({
    queryKey: ['admin-logs', page],
    queryFn: () => adminApi.logs(page),
  });

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-border/70 bg-card/70 shadow-soft">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border/70 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Resource</th>
              <th className="px-4 py-3 font-medium">Workspace</th>
            </tr>
          </thead>
          <tbody>
            {logs.isLoading && (
              <tr>
                <td colSpan={5} className="p-4">
                  <Skeleton className="h-20 w-full" />
                </td>
              </tr>
            )}
            {(logs.data?.items ?? []).map((log) => (
              <tr key={log.id} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-xs">
                  {log.actor ? (
                    <>
                      <p>{log.actor.name}</p>
                      <p className="text-muted-foreground">{log.actor.email}</p>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge>{log.action}</Badge>
                </td>
                <td className="px-4 py-3 text-xs">
                  {log.resource}
                  {log.resourceId ? (
                    <span className="text-muted-foreground"> · {log.resourceId.slice(0, 8)}</span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {log.workspace?.name ?? '—'}
                </td>
              </tr>
            ))}
            {!logs.isLoading && (logs.data?.items.length ?? 0) === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No audit events yet. Admin mutations will appear here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Previous
        </Button>
        <span className="text-xs text-muted-foreground">
          Page {page} / {logs.data?.totalPages ?? 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= (logs.data?.totalPages ?? 1)}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
