'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { FolderPlus, MessageSquare, Pin, Plus } from 'lucide-react';
import { Button, Input, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { chatApi, chatFolderApi } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { EmptyState, PageHeader } from '@/components/layout/page';

export default function ChatListPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const router = useRouter();
  const qc = useQueryClient();
  const [folderName, setFolderName] = useState('');
  const [activeFolder, setActiveFolder] = useState<string | 'all' | 'unfiled'>('all');

  const chats = useQuery({
    queryKey: ['chats', workspace?.id],
    queryFn: () => chatApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const folders = useQuery({
    queryKey: ['chat-folders', workspace?.id],
    queryFn: () => chatFolderApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const create = useMutation({
    mutationFn: () =>
      chatApi.create(workspace!.id, {
        title: 'New chat',
        folderId: activeFolder !== 'all' && activeFolder !== 'unfiled' ? activeFolder : undefined,
      }),
    onSuccess: (chat) => {
      void qc.invalidateQueries({ queryKey: ['chats', workspace?.id] });
      router.push(`/chat/${chat.id}`);
    },
  });

  const createFolder = useMutation({
    mutationFn: () => chatFolderApi.create(workspace!.id, folderName.trim()),
    onSuccess: () => {
      setFolderName('');
      void qc.invalidateQueries({ queryKey: ['chat-folders', workspace?.id] });
    },
  });

  const filtered = useMemo(() => {
    const list = chats.data ?? [];
    if (activeFolder === 'all') return list;
    if (activeFolder === 'unfiled') return list.filter((c) => !c.folderId);
    return list.filter((c) => c.folderId === activeFolder);
  }, [chats.data, activeFolder]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4 md:p-8">
      <PageHeader title="AI Chat" description="Your private conversations with the assistant">
        <Button onClick={() => create.mutate()} disabled={!workspace || create.isPending}>
          <Plus className="size-4" />
          New chat
        </Button>
      </PageHeader>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row">
        <aside className="w-full shrink-0 space-y-2 lg:w-56">
          <button
            type="button"
            onClick={() => setActiveFolder('all')}
            className={cn(
              'flex w-full rounded-md px-3 py-2 text-left text-sm',
              activeFolder === 'all' ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            All chats
          </button>
          <button
            type="button"
            onClick={() => setActiveFolder('unfiled')}
            className={cn(
              'flex w-full rounded-md px-3 py-2 text-left text-sm',
              activeFolder === 'unfiled' ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            Unfiled
          </button>
          {(folders.data ?? []).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFolder(f.id)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm',
                activeFolder === f.id ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <span className="truncate">{f.name}</span>
              <span className="text-xs opacity-70">{f._count.chats}</span>
            </button>
          ))}
          <form
            className="flex gap-1 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (folderName.trim()) createFolder.mutate();
            }}
          >
            <Input
              placeholder="New folder"
              aria-label="New folder name"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              className="h-8 text-xs"
            />
            <Button type="submit" size="icon" variant="outline" className="size-8 shrink-0" aria-label="Create folder">
              <FolderPlus className="size-3.5" />
            </Button>
          </form>
        </aside>

        <div className="min-w-0 flex-1">
          {chats.isLoading && (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          )}
          {filtered.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {filtered.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/chat/${c.id}`}
                    className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-accent"
                  >
                    <MessageSquare className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
                    {c.isPinned && (
                      <Pin className="size-3.5 shrink-0 text-primary" aria-label="Pinned" />
                    )}
                    {c.lastMessageAt && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {relativeTime(c.lastMessageAt)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {chats.isSuccess && filtered.length === 0 && (
            <EmptyState icon={MessageSquare} title="No chats here yet">
              Start a new chat to draft, plan, or turn an answer into tasks.
            </EmptyState>
          )}
          {chats.isError && (
            <p className="text-sm text-destructive">Could not load chats. Please try again.</p>
          )}
        </div>
      </div>
    </div>
  );
}
