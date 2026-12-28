'use client';

import { useQuery } from '@tanstack/react-query';
import { Badge, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { documentApi } from '@/lib/api';
import { FileText } from 'lucide-react';

export default function DocumentsPage() {
  const workspace = useAuthStore((s) => s.workspace);

  const docs = useQuery({
    queryKey: ['documents', workspace?.id],
    queryFn: () => documentApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  return (
    <div className="flex-1 p-6 md:p-8">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Documents</h1>
      <p className="text-sm text-muted-foreground">
        Uploaded files and AI summaries (upload UI expands with S3 in later steps)
      </p>

      <div className="mt-6 space-y-2">
        {docs.isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        {(docs.data ?? []).map((d) => (
          <div
            key={d.id}
            className="flex items-center gap-3 rounded-xl border border-border/70 bg-card/70 px-4 py-3 shadow-soft backdrop-blur"
          >
            <FileText className="size-4 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{d.title}</p>
              <p className="truncate text-xs text-muted-foreground">{d.fileName}</p>
            </div>
            <Badge>{d.status}</Badge>
          </div>
        ))}
        {!docs.isLoading && (docs.data?.length ?? 0) === 0 && (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No documents yet.
          </p>
        )}
      </div>
    </div>
  );
}
