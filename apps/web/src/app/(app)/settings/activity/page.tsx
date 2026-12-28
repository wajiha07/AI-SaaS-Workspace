'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { workspaceApi } from '@/lib/api';

export default function ActivitySettingsPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const activity = useQuery({
    queryKey: ['activity', workspace?.id],
    queryFn: () => workspaceApi.activity(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  return (
    <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
      <h2 className="text-lg font-semibold">Activity</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Recent changes in {workspace?.name ?? 'this workspace'}.
      </p>
      <div className="mt-4 space-y-2">
        {activity.isError && (
          <p className="text-sm text-destructive">
            {activity.error instanceof Error ? activity.error.message : 'Could not load activity'}
          </p>
        )}
        {activity.isLoading &&
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        {(activity.data ?? []).map((item) => (
          <article key={item.id} className="rounded-lg border border-border/60 px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm">{item.summary}</p>
              <time className="shrink-0 text-[11px] text-muted-foreground">
                {new Date(item.createdAt).toLocaleString()}
              </time>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {item.actor?.name ?? 'System'}
              {item.project ? ` · ${item.project.name}` : ''}
              {item.task ? ` · ${item.task.title}` : ''}
              {` · ${item.verb}`}
            </p>
            {item.project && (
              <Link
                href={`/projects/${item.project.id}`}
                className="mt-1 inline-block text-xs underline-offset-2 hover:underline"
              >
                Open project
              </Link>
            )}
          </article>
        ))}
        {!activity.isLoading && (activity.data?.length ?? 0) === 0 && (
          <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
        )}
      </div>
    </div>
  );
}
