'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Textarea, Skeleton, Badge, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { aiApi, chatApi, chatFolderApi, promptTemplateApi } from '@/lib/api';
import { regenerateChatMessage, streamChatMessage } from '@/lib/chat-stream';
import { MarkdownMessage } from '@/components/chat/markdown-message';
import { plural } from '@/lib/format';
import { useRealtime } from '@/hooks/use-realtime';
import {
  Copy,
  Check,
  Download,
  Loader2,
  ListTodo,
  Pin,
  RefreshCw,
  Send,
  Settings2,
  Square,
} from 'lucide-react';
import Link from 'next/link';

type LocalMessage = {
  id: string;
  role: string;
  content: string;
  pending?: boolean;
};

const MODELS = ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1-mini'];

const STARTERS = [
  'Draft a project plan with milestones',
  'Summarize these meeting notes:',
  'Write a status update for the team',
];

export default function ChatDetailPage() {
  const params = useParams<{ chatId: string }>();
  const workspace = useAuthStore((s) => s.workspace);
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [content, setContent] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [localMessages, setLocalMessages] = useState<LocalMessage[]>([]);
  const [lastUsage, setLastUsage] = useState<{
    totalTokens: number;
    model: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { online, presence, typing, emitTyping } = useRealtime(workspace?.id);

  const chat = useQuery({
    queryKey: ['chat', workspace?.id, params.chatId],
    queryFn: () => chatApi.get(workspace!.id, params.chatId),
    enabled: Boolean(workspace?.id && params.chatId),
  });

  const folders = useQuery({
    queryKey: ['chat-folders', workspace?.id],
    queryFn: () => chatFolderApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const templates = useQuery({
    queryKey: ['prompt-templates', workspace?.id],
    queryFn: () => promptTemplateApi.list(workspace!.id),
    enabled: Boolean(workspace?.id && showSettings),
  });

  useEffect(() => {
    if (chat.data?.systemPrompt != null) setSystemPrompt(chat.data.systemPrompt);
  }, [chat.data?.systemPrompt]);

  useEffect(() => {
    if (chat.data?.messages && !streaming) {
      setLocalMessages(
        chat.data.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
        })),
      );
    }
  }, [chat.data?.messages, streaming]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [localMessages, streaming]);

  const othersTyping = useMemo(
    () =>
      typing.filter(
        (t) =>
          t.scope === 'chat' &&
          t.resourceId === params.chatId &&
          t.userId !== user?.id,
      ),
    [typing, params.chatId, user?.id],
  );

  function onComposerChange(value: string) {
    setContent(value);
    if (!params.chatId) return;
    emitTyping('chat', params.chatId, true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      emitTyping('chat', params.chatId, false);
    }, 1200);
  }

  async function makeTasks(text: string) {
    if (!workspace?.id || !text.trim()) return;
    setError(null);
    try {
      const result = await aiApi.createTasks(workspace.id, text);
      setNotice(
        `Created ${result.tasks.length} task${result.tasks.length === 1 ? '' : 's'} in ${result.project.name}${
          result.notice ? `. ${result.notice}` : ''
        }`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create tasks');
    }
  }

  async function handleSend() {
    if (!workspace?.id || !content.trim() || streaming) return;

    const text = content.trim();
    if (text.startsWith('/tasks')) {
      setContent('');
      await makeTasks(text.replace(/^\/tasks\s*/, '') || localMessages.at(-1)?.content || text);
      return;
    }
    setContent('');
    setError(null);
    setNotice(null);
    setStreaming(true);
    emitTyping('chat', params.chatId, false);

    const tempUserId = `temp-user-${Date.now()}`;
    const tempAsstId = `temp-asst-${Date.now()}`;
    setLocalMessages((prev) => [
      ...prev,
      { id: tempUserId, role: 'USER', content: text },
      { id: tempAsstId, role: 'ASSISTANT', content: '', pending: true },
    ]);

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      await streamChatMessage({
        workspaceId: workspace.id,
        chatId: params.chatId,
        content: text,
        signal: abort.signal,
        onEvent: (event) => {
          if (event.type === 'user_message') {
            setLocalMessages((prev) =>
              prev.map((m) => (m.id === tempUserId ? { ...m, id: event.id } : m)),
            );
          }
          if (event.type === 'delta') {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId ? { ...m, content: m.content + event.content } : m,
              ),
            );
          }
          if (event.type === 'done') {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId
                  ? {
                      id: event.assistantMessageId,
                      role: 'ASSISTANT',
                      content: event.content || m.content,
                      pending: false,
                    }
                  : m,
              ),
            );
            setLastUsage({
              totalTokens: event.usage.totalTokens,
              model: event.model,
            });
          }
          if (event.type === 'notice') setNotice(event.message);
          if (event.type === 'error') setError(event.message);
        },
      });

      void qc.invalidateQueries({ queryKey: ['chat', workspace.id, params.chatId] });
      void qc.invalidateQueries({ queryKey: ['chats', workspace.id] });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed to stream reply');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  async function handleRegenerate(messageId: string) {
    if (!workspace?.id || streaming) return;
    setError(null);
    setNotice(null);
    setStreaming(true);
    setLocalMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, content: '', pending: true } : m)),
    );

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      await regenerateChatMessage({
        workspaceId: workspace.id,
        chatId: params.chatId,
        messageId,
        signal: abort.signal,
        onEvent: (event) => {
          if (event.type === 'delta') {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.id === messageId || m.pending
                  ? { ...m, content: m.content + event.content }
                  : m,
              ),
            );
          }
          if (event.type === 'done') {
            setLocalMessages((prev) =>
              prev.map((m) =>
                m.pending || m.id === messageId
                  ? {
                      id: event.assistantMessageId,
                      role: 'ASSISTANT',
                      content: event.content || m.content,
                      pending: false,
                    }
                  : m,
              ),
            );
            setLastUsage({
              totalTokens: event.usage.totalTokens,
              model: event.model,
            });
          }
          if (event.type === 'notice') setNotice(event.message);
          if (event.type === 'error') setError(event.message);
        },
      });
      void qc.invalidateQueries({ queryKey: ['chat', workspace.id, params.chatId] });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Regenerate failed');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  async function copyMessage(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  async function exportChat() {
    if (!workspace?.id) return;
    const file = await chatApi.export(workspace.id, params.chatId);
    const blob = new Blob([file.markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const saveSettings = useMutation({
    mutationFn: () =>
      chatApi.update(workspace!.id, params.chatId, { systemPrompt: systemPrompt || null }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['chat', workspace?.id, params.chatId] });
      setShowSettings(false);
    },
  });

  const togglePin = useMutation({
    mutationFn: () => chatApi.pin(workspace!.id, params.chatId, true),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['chats', workspace?.id] }),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5 md:px-6">
        <Link href="/chat" className="text-sm text-muted-foreground hover:text-foreground">
          ← Chats
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{chat.data?.title ?? 'Chat'}</h1>
        <div className="ml-auto flex items-center gap-2">
          <span
            className={cn(
              'size-2 rounded-full',
              online ? 'bg-success' : 'bg-muted-foreground/40',
            )}
            title={online ? 'Realtime connected' : 'Realtime offline'}
          />
          {presence.length > 0 && (
            <Badge className="font-normal">{plural(presence.length, 'teammate')} online</Badge>
          )}
          <select
            aria-label="Model"
            className="h-8 rounded-md border border-border bg-background px-2 text-xs"
            value={chat.data?.model || 'gpt-4o'}
            onChange={(e) => {
              void chatApi
                .update(workspace!.id, params.chatId, { model: e.target.value })
                .then(() =>
                  qc.invalidateQueries({ queryKey: ['chat', workspace?.id, params.chatId] }),
                );
            }}
          >
            {MODELS.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
          {lastUsage && (
            <Badge className="font-normal text-muted-foreground">
              {lastUsage.model} · {lastUsage.totalTokens} tokens
            </Badge>
          )}
          <Button type="button" size="sm" variant="ghost" aria-label="Pin chat" title="Pin chat" onClick={() => togglePin.mutate()}>
            <Pin className="size-3.5" />
          </Button>
          <Button type="button" size="sm" variant="ghost" aria-label="Export chat" title="Export chat" onClick={() => void exportChat()}>
            <Download className="size-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Chat settings"
            title="Chat settings"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings2 className="size-3.5" />
          </Button>
        </div>
      </header>

      {showSettings && (
        <div className="border-b border-border bg-card px-6 py-4">
          <div className="mx-auto max-w-3xl space-y-3">
            <label className="text-xs font-medium text-muted-foreground">System prompt</label>
            <Textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Custom instructions for this chat…"
              className="min-h-[80px]"
            />
            <div className="flex flex-wrap gap-2">
              {(templates.data ?? []).slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
                  onClick={() => setSystemPrompt(t.content)}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
                value={chat.data?.folderId ?? ''}
                onChange={(e) => {
                  void chatApi
                    .move(workspace!.id, params.chatId, e.target.value || null)
                    .then(() =>
                      qc.invalidateQueries({ queryKey: ['chat', workspace?.id, params.chatId] }),
                    );
                }}
              >
                <option value="">No folder</option>
                {(folders.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                onClick={() => saveSettings.mutate()}
                disabled={saveSettings.isPending}
              >
                Save settings
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-6 md:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
        {chat.isLoading && <Skeleton className="h-24 w-full" />}
        {chat.isSuccess && localMessages.length === 0 && (
          <div className="pt-[12vh]">
            <h2 className="font-display text-xl font-semibold tracking-tight">
              What are you working on?
            </h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => onComposerChange(starter)}
                  className="rounded-lg border border-border bg-card p-3 text-left text-sm transition-colors hover:border-primary/40"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}
        {localMessages.map((m) => (
          <div
            key={m.id}
            className={cn(
              'group text-sm leading-relaxed',
              m.role === 'USER' && 'ml-auto w-fit max-w-[85%] rounded-xl bg-primary/10 px-4 py-2.5',
            )}
          >
            <p className="sr-only">{m.role === 'USER' ? 'You' : 'Assistant'}</p>
            {m.role === 'ASSISTANT' ? (
              <>
                {m.pending && !m.content ? (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" /> Thinking…
                  </span>
                ) : (
                  <MarkdownMessage content={m.content} />
                )}
                {m.pending && m.content ? (
                  <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-foreground/50 align-middle" />
                ) : null}
                {!m.pending && m.content && (
                  <div className="-ml-3 mt-1 flex gap-1 text-muted-foreground transition-opacity focus-within:opacity-100 group-hover:opacity-100 lg:opacity-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void copyMessage(m.id, m.content)}
                    >
                      {copiedId === m.id ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      Copy
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void makeTasks(m.content)}
                    >
                      <ListTodo className="size-3.5" />
                      Tasks
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={streaming}
                      onClick={() => void handleRegenerate(m.id)}
                    >
                      <RefreshCw className="size-3.5" />
                      Regenerate
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="whitespace-pre-wrap">{m.content}</p>
            )}
          </div>
        ))}
        {othersTyping.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {othersTyping.map((t) => t.name ?? 'Someone').join(', ')} typing…
          </p>
        )}
        {notice && (
          <div
            className="mx-auto max-w-3xl rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning"
            role="status"
          >
            {notice}
          </div>
        )}
        {error && (
          <p className="mx-auto max-w-3xl text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div ref={bottomRef} />
        </div>
      </div>

      <form
        className="px-4 pb-4 md:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-input bg-card p-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <Textarea
            value={content}
            onChange={(e) => onComposerChange(e.target.value)}
            placeholder="Message…  /tasks turns the last reply into project tasks"
            aria-label="Message"
            className="min-h-[44px] resize-none border-0 bg-transparent focus-visible:ring-0"
            disabled={streaming}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (content.trim() && !streaming) void handleSend();
              }
            }}
          />
          {streaming ? (
            <Button type="button" size="icon" variant="outline" aria-label="Stop" onClick={() => abortRef.current?.abort()}>
              <Square className="size-4" />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Send" disabled={!content.trim()}>
              <Send className="size-4" />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
