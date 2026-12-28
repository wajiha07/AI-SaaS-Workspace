'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALLOWED_UPLOAD_MIME } from '@ai-workspace/shared';
import { Badge, Button, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { documentApi } from '@/lib/api';
import { documentStatus, formatBytes, relativeTime } from '@/lib/format';
import { EmptyState, PageHeader } from '@/components/layout/page';
import { FileText, Upload } from 'lucide-react';

export default function DocumentsPage() {
  const workspace = useAuthStore((s) => s.workspace);

  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);

  const docs = useQuery({
    queryKey: ['documents', workspace?.id],
    queryFn: () => documentApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const id = workspace!.id;
      const doc = await documentApi.upload(id, file);
      void qc.invalidateQueries({ queryKey: ['documents', id] });
      return doc.canExtractText ? documentApi.index(id, doc.id) : null;
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['documents', workspace?.id] }),
  });

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
      <PageHeader
        title="Documents"
        description="PDF, Word (.docx), text, Markdown, and CSV files are summarized. Up to 25 MB."
      >
        {workspace?.role !== 'GUEST' && (
          <Button disabled={!workspace || upload.isPending} onClick={() => input.current?.click()}>
            <Upload className="size-4" />
            {upload.isPending ? 'Uploading…' : 'Upload'}
          </Button>
        )}
        <input
          ref={input}
          type="file"
          className="hidden"
          aria-label="Upload document"
          accept={[...ALLOWED_UPLOAD_MIME, '.md'].join(',')}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // allow picking the same file again
            if (file) upload.mutate(file);
          }}
        />
      </PageHeader>
      {upload.error && <p className="mt-3 text-sm text-destructive">{upload.error.message}</p>}
      {upload.data?.notice && (
        <p className="mt-3 text-sm text-warning">{upload.data.notice}</p>
      )}

      <div className="mt-6">
        {docs.isLoading && (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        )}
        {(docs.data?.length ?? 0) > 0 && (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {docs.data!.map((d) => {
              const status = documentStatus(d.status);
              return (
                <li key={d.id}>
                  <Link
                    href={`/documents/${d.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                      <FileText className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {d.fileName} · {formatBytes(Number(d.sizeBytes))}
                      </p>
                    </div>
                    <span className="hidden text-xs text-muted-foreground sm:block">
                      {relativeTime(d.createdAt)}
                    </span>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {docs.isError && (
          <p className="text-sm text-destructive">Could not load documents. Please try again.</p>
        )}
        {docs.isSuccess && (docs.data?.length ?? 0) === 0 && (
          <EmptyState icon={FileText} title="No documents yet.">
            Upload a file to get a summary and ask questions about it.
          </EmptyState>
        )}
      </div>
    </div>
  );
}
