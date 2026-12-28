'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { notificationApi } from '@/lib/api';
import { useRealtime } from '@/hooks/use-realtime';

export function AppTopbar() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const { lastTaskEvent } = useRealtime(workspace?.id);

  const unread = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => notificationApi.unreadCount(),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (lastTaskEvent?.type === 'notification:new') {
      void qc.invalidateQueries({ queryKey: ['notifications-unread'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    }
  }, [lastTaskEvent, qc]);

  const count = unread.data?.count ?? 0;

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/80 bg-card/40 px-4 backdrop-blur">
      <p className="truncate text-sm font-medium">{workspace?.name ?? 'Workspace'}</p>
      <Link
        href="/notifications"
        className="relative inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label="Notifications"
      >
        <Bell className="size-4" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-medium text-background">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </Link>
    </header>
  );
}
