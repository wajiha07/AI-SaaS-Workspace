'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Textarea } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { aiApi } from '@/lib/api';

const EXAMPLES = ['What is overdue?', 'Which risks do our documents mention?', 'Who is working on what?'];

export default function AskPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const [question, setQuestion] = useState('');

  const ask = useMutation({
    mutationFn: () => aiApi.ask(workspace!.id, question.trim()),
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-2xl font-semibold tracking-tight">Ask the workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search projects, tasks, documents, and chats, then answer from those sources.
        </p>

        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim() && workspace) ask.mutate();
          }}
        >
          <Textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What is still open on the launch?"
            aria-label="Question"
            className="min-h-[96px]"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
            }}
          />
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setQuestion(example)}
                className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {example}
              </button>
            ))}
          </div>
          <Button type="submit" disabled={!question.trim() || ask.isPending || !workspace}>
            {ask.isPending ? 'Asking…' : 'Ask'}
          </Button>
        </form>

        {ask.isError && (
          <p className="mt-4 text-sm text-destructive">
            {ask.error instanceof Error ? ask.error.message : 'Ask failed'}
          </p>
        )}

        {ask.data?.notice && (
          <p className="mt-4 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
            {ask.data.notice}
          </p>
        )}

        {ask.data && (
          <div className="mt-6 space-y-4">
            <article className="rounded-xl border border-border bg-card p-5 text-sm leading-relaxed whitespace-pre-wrap">
              {ask.data.answer}
            </article>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Sources
              </p>
              {ask.data.sources.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No matching records.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {ask.data.sources.map((source) => (
                    <li key={`${source.type}-${source.id}`}>
                      <Link
                        href={source.href}
                        className="block rounded-lg border border-border px-3 py-2 hover:bg-accent"
                      >
                        <p className="text-sm font-medium">
                          [{source.number}] {source.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          <span className="capitalize">{source.type}</span>
                          {source.excerpt ? ` · ${source.excerpt}` : ''}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
