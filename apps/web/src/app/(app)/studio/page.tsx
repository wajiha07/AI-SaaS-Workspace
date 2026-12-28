'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Textarea, Input, Badge, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { aiApi, promptTemplateApi } from '@/lib/api';
import { MarkdownMessage } from '@/components/chat/markdown-message';
import { Copy, Sparkles, Wand2 } from 'lucide-react';

const MODES = [
  { id: 'summary' as const, label: 'Summary', hint: 'Condense long text' },
  { id: 'email' as const, label: 'Email', hint: 'Draft a professional email' },
  { id: 'blog' as const, label: 'Blog', hint: 'Write a blog post outline' },
  { id: 'code' as const, label: 'Code', hint: 'Generate or explain code' },
];

export default function AiStudioPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('summary');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplContent, setTplContent] = useState('');

  const templates = useQuery({
    queryKey: ['prompt-templates', workspace?.id],
    queryFn: () => promptTemplateApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const generate = useMutation({
    mutationFn: () => aiApi.generate(workspace!.id, mode, input),
    onSuccess: (res) => setOutput(res.content),
  });

  const saveTemplate = useMutation({
    mutationFn: () =>
      promptTemplateApi.create(workspace!.id, {
        name: tplName,
        content: tplContent || input,
        category: mode,
      }),
    onSuccess: () => {
      setTplName('');
      setTplContent('');
      void qc.invalidateQueries({ queryKey: ['prompt-templates', workspace?.id] });
    },
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight">AI Studio</h1>
            <p className="text-sm text-muted-foreground">
              Generate content and manage reusable prompt templates
            </p>
          </div>
          <Sparkles className="size-5 text-muted-foreground" />
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                mode === m.id
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border hover:bg-accent'
              }`}
            >
              <p className="font-medium">{m.label}</p>
              <p className="text-xs opacity-70">{m.hint}</p>
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste source material or describe what you need…"
              className="min-h-[240px]"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => generate.mutate()}
                disabled={!workspace || !input.trim() || generate.isPending}
              >
                <Wand2 className="size-4" />
                {generate.isPending ? 'Generating…' : 'Generate'}
              </Button>
              {generate.data && (
                <Badge className="font-normal">
                  {generate.data.model} · {generate.data.usage.totalTokens} tokens
                  {generate.data.provider === 'mock' ? ' · mock' : ''}
                </Badge>
              )}
            </div>
            {generate.data?.notice && (
              <p className="text-sm text-amber-700 dark:text-amber-300" role="status">
                {generate.data.notice}
              </p>
            )}
            {generate.isError && (
              <p className="text-sm text-red-600">
                {(generate.error as Error).message || 'Generation failed'}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border/70 bg-card/70 p-4 shadow-soft">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium uppercase text-muted-foreground">Output</p>
              {output && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void navigator.clipboard.writeText(output)}
                >
                  <Copy className="size-3.5" /> Copy
                </Button>
              )}
            </div>
            {generate.isPending ? (
              <Skeleton className="h-40 w-full" />
            ) : output ? (
              <MarkdownMessage content={output} />
            ) : (
              <p className="text-sm text-muted-foreground">Results appear here.</p>
            )}
          </div>
        </div>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Prompt templates</h2>
          <p className="text-sm text-muted-foreground">
            Save prompts for chat system instructions or studio reuse
          </p>

          <form
            className="mt-4 grid gap-2 sm:grid-cols-[1fr_2fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (tplName.trim() && (tplContent.trim() || input.trim())) saveTemplate.mutate();
            }}
          >
            <Input
              placeholder="Template name"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
            />
            <Input
              placeholder="Template content (or uses input above)"
              value={tplContent}
              onChange={(e) => setTplContent(e.target.value)}
            />
            <Button type="submit" disabled={saveTemplate.isPending}>
              Save
            </Button>
          </form>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {(templates.data ?? []).map((t) => (
              <button
                key={t.id}
                type="button"
                className="rounded-lg border border-border/70 bg-card/50 p-3 text-left hover:border-foreground/20"
                onClick={() => {
                  setInput(t.content);
                  setTplContent(t.content);
                }}
              >
                <p className="text-sm font-medium">{t.name}</p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {t.description || t.content}
                </p>
                {t.category && (
                  <Badge className="mt-2 font-normal">{t.category}</Badge>
                )}
              </button>
            ))}
            {!templates.isLoading && (templates.data?.length ?? 0) === 0 && (
              <p className="text-sm text-muted-foreground sm:col-span-2">No templates yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
