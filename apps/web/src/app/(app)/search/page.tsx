'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Button, Input, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { searchApi } from '@/lib/api';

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
    <div className="mx-auto w-full max-w-3xl flex-1 p-6 md:p-8">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Search</h1>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(q.trim());
        }}
      >
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search projects, tasks, docs, chats…"
        />
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-8 space-y-6">
        {results.isFetching && <Skeleton className="h-24 w-full" />}
        {data && (
          <>
            <ResultGroup title="Projects">
              {data.projects.map((p) => (
                <Link key={p.id} href={`/projects/${p.id}`} className="block rounded-md px-2 py-2 hover:bg-accent">
                  {p.name}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Chats">
              {data.chats.map((c) => (
                <Link key={c.id} href={`/chat/${c.id}`} className="block rounded-md px-2 py-2 hover:bg-accent">
                  {c.title}
                </Link>
              ))}
            </ResultGroup>
            <ResultGroup title="Tasks">
              {data.tasks.map((t) => (
                <div key={t.id} className="rounded-md px-2 py-2 text-sm">
                  {t.title}
                </div>
              ))}
            </ResultGroup>
            <ResultGroup title="Documents">
              {data.documents.map((d) => (
                <div key={d.id} className="rounded-md px-2 py-2 text-sm">
                  {d.title}
                </div>
              ))}
            </ResultGroup>
            <ResultGroup title="Members">
              {data.members.map((m) => (
                <div key={m.id} className="rounded-md px-2 py-2 text-sm">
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

function ResultGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h2>
      <div className="rounded-xl border border-border/70 bg-card/60">{children}</div>
    </section>
  );
}
