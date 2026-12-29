'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Bell } from 'lucide-react';
import { Button, Skeleton, cn } from '@ai-workspace/ui';
import { notificationApi, workspaceApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

export default function NotificationsPage() {
  const qc = useQueryClient();
  const router = useRouter();

  const list = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.list(),
  });

  const markAll = useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });

  const markOne = useMutation({
    mutationFn: (id: string) => notificationApi.markRead(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void qc.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });

  async function open(item: NonNullable<typeof list.data>['items'][number]) {
    if (!item.readAt) markOne.mutate(item.id);
    const href = item.data?.href;
    if (!href) return;
    const { workspace, setWorkspace } = useAuthStore.getState();
    if (item.workspaceId && item.workspaceId !== workspace?.id) {
      const target = (await workspaceApi.list()).find((w) => w.id === item.workspaceId);
      if (!target) return; // no longer a member
      setWorkspace(target);
    }
    router.push(href);
  }

  const items = list.data?.items ?? [];
  const unread = items.filter((item) => !item.readAt).length;

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight">Notifications</h1>
            <p className="text-sm text-muted-foreground">
              {unread > 0 ? `${unread} unread` : 'You are caught up'}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            Mark all read
          </Button>
        </div>

        <div className="mt-6 space-y-2">
          {list.isLoading &&
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void open(item)}
              className={cn(
                'block w-full rounded-xl border px-4 py-3 text-left',
                item.readAt
                  ? 'border-border bg-card'
                  : 'border-foreground/20 bg-card shadow-soft',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">{item.title}</p>
                <span className="shrink-0 text-[10px] uppercase text-muted-foreground">
                  {item.type}
                </span>
              </div>
              {item.body && <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>}
              <p className="mt-2 text-[11px] text-muted-foreground">
                {new Date(item.createdAt).toLocaleString()}
              </p>
            </button>
          ))}
          {!list.isLoading && items.length === 0 && (
            <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
              <Bell className="mx-auto size-5 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">No alerts yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Invites, mentions, due dates, and billing events will show up here.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
