'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { FolderPlus, Plus, Pin } from 'lucide-react';
import { Button, Input, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { chatApi, chatFolderApi } from '@/lib/api';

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
    <div className="flex flex-1 flex-col p-6 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">AI Chat</h1>
          <p className="text-sm text-muted-foreground">Folders, pins, and workspace conversations</p>
        </div>
        <Button onClick={() => create.mutate()} disabled={!workspace || create.isPending}>
          <Plus className="size-4" />
          New chat
        </Button>
      </div>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row">
        <aside className="w-full shrink-0 space-y-2 lg:w-56">
          <button
            type="button"
            onClick={() => setActiveFolder('all')}
            className={cn(
              'flex w-full rounded-md px-3 py-2 text-left text-sm',
              activeFolder === 'all' ? 'bg-foreground text-background' : 'hover:bg-accent',
            )}
          >
            All chats
          </button>
          <button
            type="button"
            onClick={() => setActiveFolder('unfiled')}
            className={cn(
              'flex w-full rounded-md px-3 py-2 text-left text-sm',
              activeFolder === 'unfiled' ? 'bg-foreground text-background' : 'hover:bg-accent',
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
                activeFolder === f.id ? 'bg-foreground text-background' : 'hover:bg-accent',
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
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              className="h-8 text-xs"
            />
            <Button type="submit" size="icon" variant="outline" className="size-8 shrink-0">
              <FolderPlus className="size-3.5" />
            </Button>
          </form>
        </aside>

        <div className="min-w-0 flex-1 space-y-1">
          {chats.isLoading &&
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          {filtered.map((c) => (
            <Link
              key={c.id}
              href={`/chat/${c.id}`}
              className="flex items-center justify-between rounded-lg border border-transparent px-3 py-3 text-sm hover:border-border hover:bg-card/70"
            >
              <span className="font-medium">{c.title}</span>
              {c.isPinned && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Pin className="size-3" /> Pinned
                </span>
              )}
            </Link>
          ))}
          {!chats.isLoading && filtered.length === 0 && (
            <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No chats in this folder yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
