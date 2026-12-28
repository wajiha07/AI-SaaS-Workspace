'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Button, Input, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { searchApi } from '@/lib/api';

const ROW = 'block px-4 py-2.5 text-sm transition-colors hover:bg-accent';

export default function SearchPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const [q, setQ] = useState('');
  const [submitted, setSubmitted] = useState('');

  const results = useQuery({
    queryKey: ['search', workspace?.id, submitted],
    queryFn: () => searchApi.search(workspace!.id, submitted),
    enabled: Boolean(workspace?.id && submitted.length >= 2),
  });

  const data = results.data as
    | {
        projects: Array<{ id: string; name: string }>;
        tasks: Array<{ id: string; title: string; projectId: string }>;
        documents: Array<{ id: string; title: string }>;
        chats: Array<{ id: string; title: string }>;
        members: Array<{ id: string; name: string; email: string }>;
      }
    | undefined;

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 p-4 md:p-8">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Search</h1>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(q.trim());
        }}
      >
        <Input
          autoFocus
          aria-label="Search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search projects, tasks, docs, chats…"
        />
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-8 space-y-6">
        {results.isFetching && <Skeleton className="h-24 w-full" />}
        {results.isError && (
          <p className="text-sm text-destructive">Search failed. Please try again.</p>
        )}
        {data && Object.values(data).every((group) => group.length === 0) && (
          <p className="text-sm text-muted-foreground">Nothing matches “{submitted}”.</p>
        )}
        {data && (
          <>
            <ResultGroup title="Projects">
              {data.projects.map((p) => (
                <Link key={p.id} href={`/projects/${p.id}`} className={ROW}>
                  {p.name}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Chats">
              {data.chats.map((c) => (
                <Link key={c.id} href={`/chat/${c.id}`} className={ROW}>
                  {c.title}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Tasks">
              {data.tasks.map((t) => (
                <Link key={t.id} href={`/projects/${t.projectId}`} className={ROW}>
                  {t.title}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Documents">
              {data.documents.map((d) => (
                <Link key={d.id} href={`/documents/${d.id}`} className={ROW}>
                  {d.title}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Members">
              {data.members.map((m) => (
                <div key={m.id} className="px-4 py-2.5 text-sm">
                  {m.name} · {m.email}
                </div>
              ))}
            </ResultGroup>
          </>
        )}
      </div>
    </div>
  );
}

function ResultGroup({ title, children }: { title: string; children: React.ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-medium">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">{children}</div>
    </section>
  );
}
