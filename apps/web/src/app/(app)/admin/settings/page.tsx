'use client';

import { Badge } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';

export default function AdminSettingsPage() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="max-w-xl space-y-4 rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
      <h2 className="text-sm font-medium">Platform admin session</h2>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Signed in as</dt>
          <dd className="text-right">
            {user?.name}
            <br />
            <span className="text-xs text-muted-foreground">{user?.email}</span>
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Platform role</dt>
          <dd>
            <Badge>{user?.platformRole}</Badge>
          </dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Admin routes require ADMIN or SUPER_ADMIN. Role changes and flag toggles write audit
        logs. Stripe portal / env inspection can be added in Step 10.
      </p>
    </div>
  );
}
