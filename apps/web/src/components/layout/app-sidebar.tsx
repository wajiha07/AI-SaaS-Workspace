'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  MessageSquare,
  FolderKanban,
  FileText,
  Search,
  Settings,
  PanelLeftClose,
  PanelLeft,
  LogOut,
  Sparkles,
  Shield,
  Wand2,
  CalendarDays,
  MessagesSquare,
  HelpCircle,
} from 'lucide-react';
import { Button, cn } from '@ai-workspace/ui';
import { useUiStore } from '@/stores/ui-store';
import { useAuthStore } from '@/stores/auth-store';
import { authApi } from '@/lib/api';
import { ThemeToggle } from '@/components/layout/theme-toggle';

const nav = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/chat', label: 'AI Chat', icon: MessageSquare },
  { href: '/studio', label: 'AI Studio', icon: Wand2 },
  { href: '/messages', label: 'Messages', icon: MessagesSquare },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/ask', label: 'Ask', icon: HelpCircle },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const user = useAuthStore((s) => s.user);
  const workspace = useAuthStore((s) => s.workspace);
  const clear = useAuthStore((s) => s.clear);

  const isAdmin = user?.platformRole === 'ADMIN' || user?.platformRole === 'SUPER_ADMIN';
  const items = isAdmin
    ? [...nav.slice(0, -1), { href: '/admin', label: 'Admin', icon: Shield }, nav[nav.length - 1]!]
    : nav;

  async function logout() {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    clear();
    router.replace('/login');
  }

  return (
    <aside
      className={cn(
        'flex h-screen flex-col border-r border-border/80 bg-card/60 backdrop-blur-xl transition-[width] duration-200',
        sidebarOpen ? 'w-60' : 'w-[68px]',
      )}
    >
      <div className="flex items-center gap-2 px-3 py-4">
        <div className="flex size-9 items-center justify-center rounded-lg bg-foreground text-background">
          <Sparkles className="size-4" />
        </div>
        {sidebarOpen && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight">AI Workspace</p>
            <p className="truncate text-xs text-muted-foreground">{workspace?.name ?? '—'}</p>
          </div>
        )}
        <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Toggle sidebar">
          {sidebarOpen ? <PanelLeftClose className="size-4" /> : <PanelLeft className="size-4" />}
        </Button>
      </div>

      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className={cn(
            'flex w-full items-center gap-2 rounded-md border border-border/70 bg-background/50 px-2.5 py-2 text-left text-xs text-muted-foreground hover:bg-accent',
            !sidebarOpen && 'justify-center',
          )}
        >
          <Search className="size-3.5" />
          {sidebarOpen && (
            <>
              <span className="flex-1">Search…</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px]">⌘K</kbd>
            </>
          )}
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 px-2">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                active
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                !sidebarOpen && 'justify-center',
              )}
            >
              <Icon className="size-4 shrink-0" />
              {sidebarOpen && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-border/80 p-2">
        <ThemeToggle labeled={sidebarOpen} />
        <Button
          variant="ghost"
          size={sidebarOpen ? 'default' : 'icon'}
          className={cn('w-full', sidebarOpen && 'justify-start')}
          onClick={() => void logout()}
        >
          <LogOut className="size-4" />
          {sidebarOpen && <span className="truncate">{user?.name ?? 'Sign out'}</span>}
        </Button>
      </div>
    </aside>
  );
}
