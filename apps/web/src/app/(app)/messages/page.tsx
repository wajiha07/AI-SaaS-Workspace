'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Hash, Plus, SendHorizontal } from 'lucide-react';
import { Button, Input, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { messageApi, workspaceApi } from '@/lib/api';
import { MentionText } from '@/components/mentions/mention-text';
import { MentionTextarea } from '@/components/mentions/mention-textarea';
import { Avatar } from '@/components/layout/page';
import { useRealtime } from '@/hooks/use-realtime';

export default function MessagesPage() {
  return (
    <Suspense>
      <Messages />
    </Suspense>
  );
}

function Messages() {
  const linkedChannel = useSearchParams().get('channel');
  const workspace = useAuthStore((s) => s.workspace);
  const user = useAuthStore((s) => s.user);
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

  // Notifications link to a channel with ?channel=.
  useEffect(() => {
    if (linkedChannel) setChannelId(linkedChannel);
  }, [linkedChannel]);

  useEffect(() => {
    if (!channelId && !linkedChannel && channels.data?.[0]) setChannelId(channels.data[0].id);
  }, [channels.data, channelId, linkedChannel]);

  const members = useQuery({
    queryKey: ['members', workspace?.id],
    queryFn: () => workspaceApi.members(workspace!.id),
    enabled: Boolean(workspace?.id),
  });
  const people = (members.data ?? []).map((m) => m.user);
  const memberNames = people.map((person) => person.name);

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

  function sendMessage() {
    if (body.trim() && channelId && !send.isPending) send.mutate();
  }

  const bottomRef = useRef<HTMLDivElement>(null);
  const items = messages.data?.items ?? [];
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [items.length, channelId]);

  const active = channels.data?.find((channel) => channel.id === channelId);

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-3 border-b border-border p-3 md:w-60 md:border-b-0 md:border-r">
        <h1 className="hidden px-2 pt-1 font-display text-base font-semibold md:block">Channels</h1>
        <div className="flex gap-1 overflow-x-auto md:flex-col md:overflow-y-auto md:overflow-x-visible">
          {channels.isLoading && <Skeleton className="h-9 w-full" />}
          {(channels.data ?? []).map((channel) => (
            <button
              key={channel.id}
              type="button"
              aria-current={channel.id === channelId ? 'true' : undefined}
              onClick={() => setChannelId(channel.id)}
              className={cn(
                'flex h-9 shrink-0 items-center gap-2 rounded-md px-2.5 text-left text-sm transition-colors',
                channel.id === channelId
                  ? 'bg-primary/10 font-medium text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Hash className="size-3.5 shrink-0" />
              <span className="truncate">{channel.name}</span>
            </button>
          ))}
        </div>
        <form
          className="hidden gap-1 md:flex"
          onSubmit={(e) => {
            e.preventDefault();
            if (channelName.trim()) createChannel.mutate();
          }}
        >
          <Input
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            placeholder="New channel"
            aria-label="New channel name"
            className="h-8 text-xs"
          />
          <Button
            type="submit"
            size="icon"
            variant="outline"
            className="size-8 shrink-0"
            aria-label="Create channel"
            disabled={!channelName.trim() || createChannel.isPending}
          >
            <Plus />
          </Button>
        </form>
        {createChannel.error && (
          <p className="px-1 text-xs text-destructive">{createChannel.error.message}</p>
        )}
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="border-b border-border px-4 py-3 md:px-6">
          <h2 className="text-sm font-semibold">{active ? `#${active.name}` : 'Select a channel'}</h2>
          {active?.description && (
            <p className="text-xs text-muted-foreground">{active.description}</p>
          )}
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-4 md:px-6">
          {messages.isLoading && <Skeleton className="h-16 w-full" />}
          {items.map((message, i) => {
            const prev = items[i - 1];
            const at = new Date(message.createdAt);
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== at.toDateString();
            // Messages sent in a row by one person share a single name and avatar.
            const grouped =
              !newDay &&
              prev?.author.id === message.author.id &&
              at.getTime() - new Date(prev.createdAt).getTime() < 5 * 60_000;
            return (
              <div key={message.id}>
                {newDay && (
                  <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground first:mt-0">
                    <span className="h-px flex-1 bg-border" />
                    {at.toLocaleDateString(undefined, { dateStyle: 'medium' })}
                    <span className="h-px flex-1 bg-border" />
                  </div>
                )}
                <div className={cn('flex gap-3', grouped ? 'mt-0.5' : 'mt-4')}>
                  {grouped ? (
                    <span className="w-8 shrink-0" />
                  ) : (
                    <Avatar name={message.author.name} />
                  )}
                  <div className="min-w-0 max-w-prose">
                    {!grouped && (
                      <p className="text-sm font-medium">
                        {message.author.name}{' '}
                        <time
                          dateTime={message.createdAt}
                          className="ml-1 text-xs font-normal text-muted-foreground"
                        >
                          {at.toLocaleTimeString(undefined, { timeStyle: 'short' })}
                        </time>
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                      <MentionText text={message.body} names={memberNames} />
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
          {messages.isSuccess && items.length === 0 && (
            <p className="text-sm text-muted-foreground">No messages yet. Say hello.</p>
          )}
          {messages.isError && (
            <p className="text-sm text-destructive">Could not load messages. Please try again.</p>
          )}
          <div ref={bottomRef} />
        </div>
        {send.error && <p className="px-6 pb-2 text-sm text-destructive">{send.error.message}</p>}
        <form
          className="flex items-end gap-2 border-t border-border p-3 md:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <MentionTextarea
            value={body}
            onValueChange={setBody}
            people={people.filter((person) => person.id !== user?.id)}
            onSubmit={sendMessage}
            rows={1}
            maxLength={10000}
            placeholder={channelId ? `Message #${active?.name ?? 'channel'}` : 'Pick a channel'}
            aria-label="Message"
            className="[field-sizing:content] max-h-40 min-h-10 resize-none"
            disabled={!channelId}
          />
          <Button
            type="submit"
            className="h-10"
            disabled={!body.trim() || !channelId || send.isPending}
          >
            <SendHorizontal /> Send
          </Button>
        </form>
      </section>
    </div>
  );
}
