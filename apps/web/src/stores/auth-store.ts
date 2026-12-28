import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PublicUser, WorkspaceSummary } from '@ai-workspace/shared';

interface AuthState {
  accessToken: string | null;
  user: PublicUser | null;
  workspace: WorkspaceSummary | null;
  setSession: (accessToken: string, user: PublicUser) => void;
  setUser: (user: PublicUser) => void;
  setWorkspace: (workspace: WorkspaceSummary | null) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      workspace: null,
      setSession: (accessToken, user) => set({ accessToken, user }),
      setUser: (user) => set({ user }),
      setWorkspace: (workspace) => set({ workspace }),
      clear: () => set({ accessToken: null, user: null, workspace: null }),
    }),
    { name: 'awp-auth' },
  ),
);
