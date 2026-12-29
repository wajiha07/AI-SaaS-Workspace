'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/auth-store';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4000';

export type PresenceUser = { userId: string; name?: string };
export type TypingUser = {
  userId: string;
  name?: string;
  scope: string;
  resourceId: string;
  typing: boolean;
};

export function useRealtime(workspaceId?: string) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const selfId = useAuthStore((s) => s.user?.id);
  const socketRef = useRef<Socket | null>(null);
  const [online, setOnline] = useState(false);
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [typing, setTyping] = useState<TypingUser[]>([]);
  const [lastTaskEvent, setLastTaskEvent] = useState<{
    type: string;
    payload: unknown;
    at: number;
  } | null>(null);

  useEffect(() => {
    if (!accessToken) return;

    const socket = io(`${WS_URL}/realtime`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setOnline(true);
      socket.emit('user:subscribe');
      if (workspaceId) {
        socket.emit(
          'workspace:join',
          { workspaceId },
          (reply?: { online?: PresenceUser[] }) => setPresence(reply?.online ?? []),
        );
      }
    });
    socket.on('disconnect', () => setOnline(false));

    socket.on('presence:join', (user: PresenceUser) => {
      setPresence((prev) =>
        prev.some((p) => p.userId === user.userId) ? prev : [...prev, user],
      );
    });
    socket.on('presence:leave', (user: PresenceUser) => {
      setPresence((prev) => prev.filter((p) => p.userId !== user.userId));
    });

    socket.on('typing:update', (payload: TypingUser) => {
      setTyping((prev) => {
        const without = prev.filter(
          (t) =>
            !(
              t.userId === payload.userId &&
              t.scope === payload.scope &&
              t.resourceId === payload.resourceId
            ),
        );
        return payload.typing ? [...without, payload] : without;
      });
    });

    const onTask = (type: string) => (payload: unknown) => {
      setLastTaskEvent({ type, payload, at: Date.now() });
    };
    socket.on('task:created', onTask('task:created'));
    socket.on('task:updated', onTask('task:updated'));
    socket.on('task:deleted', onTask('task:deleted'));
    socket.on('comment:created', onTask('comment:created'));
    socket.on('message:created', onTask('message:created'));
    socket.on('notification:new', onTask('notification:new'));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setPresence([]);
      setTyping([]);
    };
  }, [accessToken, workspaceId]);

  const emitTyping = useCallback(
    (scope: string, resourceId: string, isTyping: boolean) => {
      socketRef.current?.emit(isTyping ? 'typing:start' : 'typing:stop', {
        scope,
        resourceId,
      });
    },
    [],
  );

  const joinProject = useCallback((projectId: string) => {
    socketRef.current?.emit('project:join', { projectId });
  }, []);

  return {
    online,
    /** Other people with this workspace open. */
    presence: useMemo(() => presence.filter((p) => p.userId !== selfId), [presence, selfId]),
    typing,
    lastTaskEvent,
    socket: socketRef,
    emitTyping,
    joinProject,
  };
}
