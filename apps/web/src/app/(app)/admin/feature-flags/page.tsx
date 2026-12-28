'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminFeatureFlagsPage() {
  const qc = useQueryClient();
  const flags = useQuery({
    queryKey: ['admin-flags'],
    queryFn: () => adminApi.featureFlags(),
  });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      adminApi.updateFeatureFlag(id, { enabled }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-flags'] }),
  });

  return (
    <div className="space-y-3">
      {flags.isLoading && <Skeleton className="h-32 w-full" />}
      {(flags.data ?? []).map((f) => (
        <div
          key={f.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/70 px-4 py-3 shadow-soft"
        >
          <div>
            <div className="flex items-center gap-2">
              <p className="font-mono text-sm font-medium">{f.key}</p>
              <Badge className={f.enabled ? '' : 'opacity-60'}>
                {f.enabled ? 'On' : 'Off'}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {f.description ?? 'No description'} · rollout {f.rolloutPct}%
            </p>
          </div>
          <Button
            size="sm"
            variant={f.enabled ? 'outline' : 'default'}
            disabled={toggle.isPending}
            onClick={() => toggle.mutate({ id: f.id, enabled: !f.enabled })}
          >
            {f.enabled ? 'Disable' : 'Enable'}
          </Button>
        </div>
      ))}
      {!flags.isLoading && (flags.data?.length ?? 0) === 0 && (
        <p className="text-sm text-muted-foreground">No feature flags seeded.</p>
      )}
    </div>
  );
}
