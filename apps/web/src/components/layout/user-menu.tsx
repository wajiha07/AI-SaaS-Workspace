'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChevronsUpDown, LogOut, Moon, Sun, UserRound } from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from '@ai-workspace/ui';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Avatar } from '@/components/layout/page';

const ITEM =
  'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors hover:bg-accent';

export function UserMenu({ expanded }: { expanded: boolean }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const dark = resolvedTheme !== 'light';
  if (!user) return null;

  async function logout() {
    try {
      await authApi.logout();
    } catch {
      /* the local session is cleared either way */
    }
    clear();
    router.replace('/login');
  }

  return (
    <div
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-20 mb-1 w-56 rounded-lg border border-border bg-popover p-1 shadow-glass">
            <p className="truncate px-2.5 py-2 text-xs text-muted-foreground">{user.email}</p>
            <Link href="/settings/profile" className={ITEM} onClick={() => setOpen(false)}>
              <UserRound className="size-4 text-muted-foreground" /> Profile
            </Link>
            <button type="button" className={ITEM} onClick={() => setTheme(dark ? 'light' : 'dark')}>
              {dark ? (
                <Sun className="size-4 text-muted-foreground" />
              ) : (
                <Moon className="size-4 text-muted-foreground" />
              )}
              {dark ? 'Light mode' : 'Dark mode'}
            </button>
            <button type="button" className={ITEM} onClick={() => void logout()}>
              <LogOut className="size-4 text-muted-foreground" /> Sign out
            </button>
          </div>
        </>
      )}
      <button
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-accent',
          !expanded && 'justify-center',
        )}
      >
        <Avatar name={user.name} className="size-7" />
        {expanded && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{user.name}</span>
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </>
        )}
      </button>
    </div>
  );
}
