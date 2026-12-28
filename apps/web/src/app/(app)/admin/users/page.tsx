'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Input, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

const ROLES = ['USER', 'ADMIN', 'SUPER_ADMIN'] as const;

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const users = useQuery({
    queryKey: ['admin-users', page, q],
    queryFn: () => adminApi.users({ page, pageSize: 20, q: q || undefined }),
  });

  const updateRole = useMutation({
    mutationFn: ({ id, platformRole }: { id: string; platformRole: string }) =>
      adminApi.updateUserRole(id, platformRole),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteUser(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-users'] }),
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
          placeholder="Search name or email…"
          className="max-w-sm"
        />
        <p className="text-xs text-muted-foreground">{users.data?.total ?? 0} users</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/70 bg-card/70 shadow-soft">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border/70 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Workspaces</th>
              <th className="px-4 py-3 font-medium">Last login</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.isLoading && (
              <tr>
                <td colSpan={5} className="p-4">
                  <Skeleton className="h-20 w-full" />
                </td>
              </tr>
            )}
            {(users.data?.items ?? []).map((u) => (
              <tr key={u.id} className="border-b border-border/40 last:border-0">
                <td className="px-4 py-3">
                  <p className="font-medium">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                  <div className="mt-1 flex gap-1">
                    {u.emailVerifiedAt && <Badge className="text-[10px]">Verified</Badge>}
                    {u.twoFactorEnabled && <Badge className="text-[10px]">2FA</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <select
                    className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                    value={u.platformRole}
                    disabled={updateRole.isPending || u.id === me?.id}
                    onChange={(e) =>
                      updateRole.mutate({ id: u.id, platformRole: e.target.value })
                    }
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">{u._count.memberships}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}
                </td>
                <td className="px-4 py-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={u.id === me?.id || remove.isPending}
                    onClick={() => {
                      if (confirm(`Soft-delete ${u.email}?`)) remove.mutate(u.id);
                    }}
                  >
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </Button>
        <span className="text-xs text-muted-foreground">
          Page {users.data?.page ?? page} / {users.data?.totalPages ?? 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={(users.data?.page ?? 1) >= (users.data?.totalPages ?? 1)}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
