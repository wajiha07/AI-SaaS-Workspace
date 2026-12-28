import { API_URL, ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export type ChatSseEvent =
  | { type: 'user_message'; id: string; content: string }
  | { type: 'notice'; message: string }
  | { type: 'delta'; content: string }
  | {
      type: 'done';
      assistantMessageId: string;
      content: string;
      model: string;
      usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    }
  | { type: 'error'; message: string };

/**
 * POST SSE stream for chat completions. Call abort() to stop generation.
 */
export async function streamChatMessage(opts: {
  workspaceId: string;
  chatId: string;
  content: string;
  signal?: AbortSignal;
  onEvent: (event: ChatSseEvent) => void;
}): Promise<void> {
  return readSse(
    `${API_URL}/workspaces/${opts.workspaceId}/chats/${opts.chatId}/messages/stream`,
    { content: opts.content },
    opts.signal,
    opts.onEvent,
  );
}

export async function regenerateChatMessage(opts: {
  workspaceId: string;
  chatId: string;
  messageId: string;
  signal?: AbortSignal;
  onEvent: (event: ChatSseEvent) => void;
}): Promise<void> {
  return readSse(
    `${API_URL}/workspaces/${opts.workspaceId}/chats/${opts.chatId}/messages/${opts.messageId}/regenerate/stream`,
    undefined,
    opts.signal,
    opts.onEvent,
  );
}

async function readSse(
  url: string,
  body: unknown | undefined,
  signal: AbortSignal | undefined,
  onEvent: (event: ChatSseEvent) => void,
) {
  const token = useAuthStore.getState().accessToken;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
    signal,
  });

  if (!res.ok) {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    if (res.status === 401) useAuthStore.getState().clear();
    throw new ApiError(res.status, payload);
  }

  if (!res.body) throw new Error('No response body for SSE stream');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const line = part
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.startsWith('data:'));
      if (!line) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === '[DONE]') continue;
      try {
        onEvent(JSON.parse(raw) as ChatSseEvent);
      } catch {
        // ignore bad frames
      }
    }
  }
}
