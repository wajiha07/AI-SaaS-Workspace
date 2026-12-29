'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Badge, Button, Skeleton, Textarea, Input } from '@ai-workspace/ui';
import { documentStatus } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';
import { documentApi } from '@/lib/api';

export default function DocumentDetailPage() {
  const params = useParams<{ documentId: string }>();
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const router = useRouter();
  const [text, setText] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);

  const doc = useQuery({
    queryKey: ['document', workspace?.id, params.documentId],
    queryFn: () => documentApi.get(workspace!.id, params.documentId),
    enabled: Boolean(workspace?.id && params.documentId),
  });

  const index = useMutation({
    mutationFn: () =>
      documentApi.index(workspace!.id, params.documentId, text.trim() || undefined),
    onSuccess: () => setText(''),
    onSettled: () =>
      void qc.invalidateQueries({ queryKey: ['document', workspace?.id, params.documentId] }),
  });

  const download = useMutation({
    mutationFn: () => documentApi.downloadUrl(workspace!.id, params.documentId),
    onSuccess: (url) => window.location.assign(url),
  });

  const remove = useMutation({
    mutationFn: () => documentApi.remove(workspace!.id, params.documentId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['documents', workspace?.id] });
      router.replace('/documents');
    },
  });
  const canDelete = workspace?.role === 'OWNER' || workspace?.role === 'MANAGER';
  const actionError = download.error ?? remove.error;

  const ask = useMutation({
    mutationFn: () => documentApi.ask(workspace!.id, params.documentId, question),
    onSuccess: (data) => setAnswer(data.answer),
  });

  const status = documentStatus(doc.data?.status);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 md:p-8">
      <Link href="/documents" className="text-sm text-muted-foreground hover:text-foreground">
        ← Documents
      </Link>

      {doc.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="rounded-xl border border-border bg-card p-6 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{doc.data?.title}</h1>
              <p className="text-sm text-muted-foreground">{doc.data?.fileName}</p>
            </div>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <div className="mt-4 flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={download.isPending}
              onClick={() => download.mutate()}
            >
              Download
            </Button>
            {canDelete && (
              <Button
                size="sm"
                variant="ghost"
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm('Delete this document and its file?')) remove.mutate();
                }}
              >
                Delete
              </Button>
            )}
          </div>
          {actionError && <p className="mt-2 text-sm text-destructive">{actionError.message}</p>}
          {doc.data?.status === 'FAILED' && doc.data.errorMessage && (
            <p className="mt-3 text-sm text-destructive">{doc.data.errorMessage}</p>
          )}
          {doc.data?.summary && (
            <div className="mt-4 rounded-lg bg-muted/40 p-4 text-sm whitespace-pre-wrap">
              {doc.data.summary}
            </div>
          )}
          {(doc.data?.keywords?.length ?? 0) > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {doc.data!.keywords.map((k) => (
                <Badge key={k} className="font-normal">
                  {k}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
        <h2 className="text-sm font-medium">Index / summarize</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Leave this empty to read the uploaded file again, or paste text to use instead.
        </p>
        <Textarea
          className="mt-3 min-h-[140px]"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste document text…"
        />
        <Button
          className="mt-3"
          disabled={index.isPending}
          onClick={() => index.mutate()}
        >
          {index.isPending ? 'Indexing…' : 'Index with AI'}
        </Button>
        {index.error && <p className="mt-2 text-sm text-destructive">{index.error.message}</p>}
        {index.data?.notice && (
          <p className="mt-2 text-sm text-warning">{index.data.notice}</p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 shadow-soft">
        <h2 className="text-sm font-medium">Ask this document</h2>
        <div className="mt-3 flex gap-2">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What are the key risks?"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && question.trim()) ask.mutate();
            }}
          />
          <Button disabled={!question.trim() || ask.isPending} onClick={() => ask.mutate()}>
            Ask
          </Button>
        </div>
        {ask.error && <p className="mt-2 text-sm text-destructive">{ask.error.message}</p>}
        {ask.data?.notice && (
          <p className="mt-2 text-sm text-warning">{ask.data.notice}</p>
        )}
        {answer && (
          <div className="mt-4 whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm">{answer}</div>
        )}
        {(ask.data?.citations.length ?? 0) > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-muted-foreground">Related passages</summary>
            <ul className="mt-2 space-y-2">
              {ask.data!.citations.map((c) => (
                <li key={c.chunkIndex} className="border-l-2 border-border pl-3 text-muted-foreground">
                  {c.excerpt}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
