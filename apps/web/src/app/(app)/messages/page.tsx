'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button, Input, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { messageApi } from '@/lib/api';
import { useRealtime } from '@/hooks/use-realtime';

export default function MessagesPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [channelId, setChannelId] = useState<string | null>(null);
  const [channelName, setChannelName] = useState('');
  const [body, setBody] = useState('');
  const { lastTaskEvent } = useRealtime(workspace?.id);

  const channels = useQuery({
    queryKey: ['channels', workspace?.id],
    queryFn: () => messageApi.channels(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  useEffect(() => {
    if (!channelId && channels.data?.[0]) setChannelId(channels.data[0].id);
  }, [channels.data, channelId]);

  const messages = useQuery({
    queryKey: ['channel-messages', workspace?.id, channelId],
    queryFn: () => messageApi.messages(workspace!.id, channelId!),
    enabled: Boolean(workspace?.id && channelId),
  });

  useEffect(() => {
    const payload = lastTaskEvent?.payload as { channelId?: string } | undefined;
    if (lastTaskEvent?.type === 'message:created' || payload?.channelId) {
      void qc.invalidateQueries({ queryKey: ['channel-messages', workspace?.id, channelId] });
    }
  }, [lastTaskEvent, qc, workspace?.id, channelId]);

  const createChannel = useMutation({
    mutationFn: () => messageApi.createChannel(workspace!.id, channelName),
    onSuccess: (channel) => {
      setChannelName('');
      setChannelId(channel.id);
      void qc.invalidateQueries({ queryKey: ['channels', workspace?.id] });
    },
  });

  const send = useMutation({
    mutationFn: () => messageApi.post(workspace!.id, channelId!, body),
    onSuccess: () => {
      setBody('');
      void qc.invalidateQueries({ queryKey: ['channel-messages', workspace?.id, channelId] });
    },
  });

  const active = channels.data?.find((channel) => channel.id === channelId);

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-64 shrink-0 flex-col border-r border-border/80 p-4">
        <h1 className="font-display text-lg font-semibold">Messages</h1>
        <p className="mt-1 text-xs text-muted-foreground">Team channels, separate from AI chat</p>
        <div className="mt-4 space-y-1 overflow-y-auto">
          {channels.isLoading && <Skeleton className="h-8 w-full" />}
          {(channels.data ?? []).map((channel) => (
            <button
              key={channel.id}
              type="button"
              onClick={() => setChannelId(channel.id)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm',
                channel.id === channelId ? 'bg-foreground text-background' : 'hover:bg-accent',
              )}
            >
              <span className="truncate">#{channel.name}</span>
              <span className="text-[10px] opacity-70">{channel._count.messages}</span>
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (channelName.trim()) createChannel.mutate();
          }}
        >
          <Input
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            placeholder="new-channel"
            className="h-8 text-xs"
          />
          <Button type="submit" size="sm" variant="outline">
            Add
          </Button>
        </form>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-border/80 px-6 py-4">
          <h2 className="font-medium">{active ? `#${active.name}` : 'Select a channel'}</h2>
          {active?.description && (
            <p className="text-xs text-muted-foreground">{active.description}</p>
          )}
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
          {messages.isLoading && <Skeleton className="h-16 w-full" />}
          {(messages.data?.items ?? []).map((message) => (
            <div key={message.id} className="rounded-lg border border-border/60 bg-card/60 px-3 py-2">
              <p className="text-xs text-muted-foreground">
                {message.author.name} · {new Date(message.createdAt).toLocaleString()}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{message.body}</p>
            </div>
          ))}
          {!messages.isLoading && (messages.data?.items.length ?? 0) === 0 && channelId && (
            <p className="text-sm text-muted-foreground">No messages yet.</p>
          )}
        </div>
        <form
          className="flex gap-2 border-t border-border/80 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim() && channelId) send.mutate();
          }}
        >
          <Input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={channelId ? `Message #${active?.name ?? 'channel'}` : 'Pick a channel'}
            disabled={!channelId}
          />
          <Button type="submit" disabled={!body.trim() || !channelId || send.isPending}>
            Send
          </Button>
        </form>
      </section>
    </div>
  );
}
