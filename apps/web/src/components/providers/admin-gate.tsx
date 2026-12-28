'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';

function isAdminRole(role?: string | null) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function AdminGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);

  useEffect(() => {
    if (!accessToken) {
      router.replace('/login');
      return;
    }
    if (user && !isAdminRole(user.platformRole)) {
      router.replace('/dashboard');
    }
  }, [accessToken, user, router]);

  if (!user) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <Skeleton className="h-24 w-full max-w-md" />
      </div>
    );
  }

  if (!isAdminRole(user.platformRole)) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Admin access required.
      </div>
    );
  }

  return <>{children}</>;
}
