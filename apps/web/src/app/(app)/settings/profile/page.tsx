'use client';

import { useAuthStore } from '@/stores/auth-store';
import { Badge } from '@ai-workspace/ui';

export default function ProfileSettingsPage() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur">
      <h2 className="text-lg font-semibold">Profile</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Name</dt>
          <dd>{user?.name}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Email</dt>
          <dd>{user?.email}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Email verified</dt>
          <dd>
            <Badge>{user?.emailVerified ? 'Yes' : 'No'}</Badge>
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">2FA</dt>
          <dd>
            <Badge>{user?.twoFactorEnabled ? 'Enabled' : 'Off'}</Badge>
          </dd>
        </div>
      </dl>
    </div>
  );
}
