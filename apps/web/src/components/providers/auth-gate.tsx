'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { authApi, workspaceApi } from '@/lib/api';
import { Skeleton } from '@ai-workspace/ui';

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const token = useAuthStore.getState().accessToken;
      if (!token) {
        router.replace('/login');
        return;
      }
      try {
        const me = await authApi.me();
        if (cancelled) return;
        useAuthStore.getState().setUser(me);

        // The stored copy may be stale: role or plan changed, or the user was removed.
        const list = await workspaceApi.list();
        if (cancelled) return;
        const current = useAuthStore.getState().workspace;
        useAuthStore
          .getState()
          .setWorkspace(list.find((w) => w.id === current?.id) ?? list[0] ?? null);
        setReady(true);
      } catch {
        useAuthStore.getState().clear();
        router.replace('/login');
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [accessToken, router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="w-full max-w-sm space-y-3 p-6">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
