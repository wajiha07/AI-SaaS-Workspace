import type { PublicUser } from '@ai-workspace/shared';
import { workspaceApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

/** Stores the session and picks a workspace, creating the first one for new users. */
export async function startSession(accessToken: string, user: PublicUser) {
  const { setSession, setWorkspace } = useAuthStore.getState();
  setSession(accessToken, user);
  const list = await workspaceApi.list();
  const current = useAuthStore.getState().workspace;
  const workspace =
    list.find((w) => w.id === current?.id) ??
    list[0] ??
    (await workspaceApi.create(`${user.name.split(' ')[0]}'s Workspace`));
  setWorkspace(workspace);
}

/** Only same-site paths, so `?next=` cannot send people to another website. */
export function safeNext(next: string | null): string {
  if (!next?.startsWith('/') || !URL.canParse(next, window.location.origin)) return '/dashboard';
  const url = new URL(next, window.location.origin);
  // "/.//evil.com" stays on this origin but its path, "//evil.com", would not.
  if (url.origin !== window.location.origin || url.pathname.startsWith('//')) return '/dashboard';
  return url.pathname + url.search;
}
