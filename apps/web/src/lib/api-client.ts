/**
 * Typed API client with Bearer injection from auth store.
 */

import type { PublicUser } from '@ai-workspace/shared';
import { useAuthStore } from '@/stores/auth-store';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: unknown,
    message?: string,
  ) {
    super(message ?? extractDetail(body) ?? `API error ${status}`);
    this.name = 'ApiError';
  }
}

function extractDetail(body: unknown): string | undefined {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail?: unknown }).detail;
    return typeof detail === 'string' ? detail : undefined;
  }
  return undefined;
}

type RequestOptions = Omit<RequestInit, 'body' | 'headers'> & {
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
};

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Trade the httpOnly refresh cookie for a new access token.
 * Resolves to null when the session is really over; throws on network/server errors.
 *
 * Refresh tokens are single-use and reusing one revokes the whole session, so
 * refreshes are shared within a tab and serialized across tabs.
 */
function refreshAccessToken(staleToken: string): Promise<string | null> {
  refreshInFlight ??= withRefreshLock(async () => {
    // Another tab may have refreshed (or signed out) while we waited for the lock.
    await useAuthStore.persist.rehydrate();
    const current = useAuthStore.getState().accessToken;
    if (current !== staleToken) return current;

    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      credentials: 'include',
    });
    if (res.status === 401) return null;
    if (!res.ok) throw new Error(`Token refresh failed (${res.status})`);

    const data = (await res.json()) as { accessToken: string; user: PublicUser };
    useAuthStore.getState().setSession(data.accessToken, data.user);
    return data.accessToken;
  }).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  // Web Locks needs a secure context; fall back to per-tab sharing without it.
  if (typeof navigator === 'undefined' || !navigator.locks) return fn();
  return (await navigator.locks.request('awp-auth-refresh', fn)) as T;
}

/** fetch with the Bearer token attached; on 401, refreshes once and retries. */
export async function fetchWithAuth(
  url: string,
  init: RequestInit & { headers?: Record<string, string> },
  token = useAuthStore.getState().accessToken,
): Promise<Response> {
  const send = (accessToken: string | null) =>
    fetch(url, {
      ...init,
      headers: {
        ...init.headers,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      credentials: 'include',
    });

  const res = await send(token);
  if (res.status !== 401 || !token) return res;

  let fresh: string | null;
  try {
    fresh = await refreshAccessToken(token);
  } catch {
    // API unreachable or rate limited: keep the session so a later request can retry.
    return res;
  }
  if (!fresh) {
    useAuthStore.getState().clear();
    return res;
  }
  return send(fresh);
}

export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuth, headers, ...rest } = options;
  const init = {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  };

  const res = await fetchWithAuth(`${API_URL}${path}`, init, skipAuth ? null : undefined);

  if (!res.ok) {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    throw new ApiError(res.status, payload);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export { API_URL };
