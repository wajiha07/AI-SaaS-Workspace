'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Skeleton } from '@ai-workspace/ui';
import { notificationApi } from '@/lib/api';

export default function NotificationSettingsPage() {
  const qc = useQueryClient();

  const prefs = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => notificationApi.preferences(),
  });

  const update = useMutation({
    mutationFn: (data: Record<string, unknown>) => notificationApi.updatePreferences(data),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notification-prefs'] }),
  });

  const toggles = [
    { key: 'inAppEnabled', label: 'In-app notifications', hint: 'Show alerts inside the product' },
    { key: 'emailEnabled', label: 'Email notifications', hint: 'Send important updates by email' },
    { key: 'pushEnabled', label: 'Push notifications', hint: 'Browser / device push when enabled' },
    { key: 'marketingEnabled', label: 'Product updates', hint: 'Occasional feature announcements' },
  ] as const;

  return (
    <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur">
      <h2 className="text-lg font-semibold">Notifications</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Control how AI Workspace reaches you
      </p>

      {prefs.isLoading && <Skeleton className="mt-6 h-32 w-full" />}

      {prefs.data && (
        <div className="mt-6 space-y-4">
          {toggles.map((t) => {
            const on = Boolean(prefs.data[t.key]);
            return (
              <div
                key={t.key}
                className="flex items-center justify-between gap-4 border-b border-border/50 pb-4"
              >
                <div>
                  <p className="text-sm font-medium">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.hint}</p>
                </div>
                <Button
                  size="sm"
                  variant={on ? 'default' : 'outline'}
                  disabled={update.isPending}
                  onClick={() => update.mutate({ [t.key]: !on })}
                >
                  {on ? 'On' : 'Off'}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
