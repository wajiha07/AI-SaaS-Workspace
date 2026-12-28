'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { Bell, Menu } from 'lucide-react';
import { Button } from '@ai-workspace/ui';
import { pageTitle } from '@/lib/nav';
import { useUiStore } from '@/stores/ui-store';
import { useAuthStore } from '@/stores/auth-store';
import { notificationApi } from '@/lib/api';
import { useRealtime } from '@/hooks/use-realtime';

export function AppTopbar() {
  const workspace = useAuthStore((s) => s.workspace);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const title = pageTitle(usePathname());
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
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 lg:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Open menu"
        onClick={() => setMobileNavOpen(true)}
      >
        <Menu />
      </Button>
      <p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        <span className="truncate text-muted-foreground">{workspace?.name ?? 'Workspace'}</span>
        {title && (
          <>
            <span className="text-muted-foreground/50">/</span>
            <span className="shrink-0 font-medium">{title}</span>
          </>
        )}
      </p>
      <Link
        href="/notifications"
        className="relative inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
      >
        <Bell className="size-4" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </Link>
    </header>
  );
}
