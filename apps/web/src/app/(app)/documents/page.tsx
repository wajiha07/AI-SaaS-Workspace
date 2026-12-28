'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALLOWED_UPLOAD_MIME } from '@ai-workspace/shared';
import { Badge, Button, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { documentApi } from '@/lib/api';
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
    <div className="flex-1 p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Documents</h1>
          <p className="text-sm text-muted-foreground">
            PDF, Word (.docx), text, Markdown, and CSV files are summarized. Up to 25 MB.
          </p>
        </div>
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
      </div>
      {upload.error && <p className="mt-3 text-sm text-destructive">{upload.error.message}</p>}
      {upload.data?.notice && (
        <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">{upload.data.notice}</p>
      )}

      <div className="mt-6 space-y-2">
        {docs.isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        {(docs.data ?? []).map((d) => (
          <Link
            key={d.id}
            href={`/documents/${d.id}`}
            className="flex items-center gap-3 rounded-xl border border-border/70 bg-card/70 px-4 py-3 shadow-soft backdrop-blur"
          >
            <FileText className="size-4 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{d.title}</p>
              <p className="truncate text-xs text-muted-foreground">{d.fileName}</p>
            </div>
            <Badge>{d.status === 'PENDING' ? 'STORED' : d.status}</Badge>
          </Link>
        ))}
        {docs.isError && (
          <p className="text-sm text-destructive">Could not load documents. Please try again.</p>
        )}
        {docs.isSuccess && (docs.data?.length ?? 0) === 0 && (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No documents yet.
          </p>
        )}
      </div>
    </div>
  );
}
