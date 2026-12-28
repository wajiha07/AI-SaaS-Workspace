'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeft, PanelLeftClose, Search, X } from 'lucide-react';
import { Button, cn } from '@ai-workspace/ui';
import { useUiStore } from '@/stores/ui-store';
import { useAuthStore } from '@/stores/auth-store';
import { ADMIN_ITEM, NAV_GROUPS, SETTINGS_ITEM, isActive, type NavItem } from '@/lib/nav';
import { BrandMark } from '@/components/layout/brand-mark';
import { UserMenu } from '@/components/layout/user-menu';
import { WorkspaceSwitcher } from '@/components/layout/workspace-switcher';

/** A column on large screens, a drawer on small ones. */
export function AppSidebar() {
  const pathname = usePathname();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);

  useEffect(() => setMobileNavOpen(false), [pathname, setMobileNavOpen]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen, setMobileNavOpen]);

  return (
    <>
      <aside
        className={cn(
          'hidden h-full shrink-0 border-r border-border bg-card transition-[width] duration-200 lg:block',
          sidebarOpen ? 'w-60' : 'w-16',
        )}
      >
        <SidebarContent expanded={sidebarOpen} />
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal aria-label="Menu">
          <div
            className="absolute inset-0 animate-fade-in bg-black/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-in slide-in-from-left border-r border-border bg-card duration-200">
            <SidebarContent expanded drawer />
          </aside>
        </div>
      )}
    </>
  );
}

function SidebarContent({ expanded, drawer = false }: { expanded: boolean; drawer?: boolean }) {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const role = useAuthStore((s) => s.user?.platformRole);
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const collapse = (
    <Button
      variant="ghost"
      size="icon"
      className="size-8 text-muted-foreground"
      onClick={() => (drawer ? setMobileNavOpen(false) : toggleSidebar())}
      aria-label={drawer ? 'Close menu' : 'Toggle sidebar'}
    >
      {drawer ? <X /> : expanded ? <PanelLeftClose /> : <PanelLeft />}
    </Button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex items-center gap-2.5 px-3 py-3', !expanded && 'flex-col')}>
        <BrandMark />
        {expanded && <p className="flex-1 truncate text-sm font-semibold">AI Workspace</p>}
        {collapse}
      </div>

      {expanded && <WorkspaceSwitcher />}

      <div className="px-2 pb-1">
        <button
          type="button"
          aria-label="Search"
          onClick={() => {
            setMobileNavOpen(false);
            setCommandPaletteOpen(true);
          }}
          className={cn(
            'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
            !expanded && 'justify-center',
          )}
        >
          <Search className="size-4 shrink-0" />
          {expanded && (
            <>
              <span className="flex-1 text-left">Search</span>
              <kbd className="rounded border border-border px-1.5 font-mono text-[11px]">⌘K</kbd>
            </>
          )}
        </button>
      </div>

      <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-2 py-1">
        {NAV_GROUPS.map((group) => (
          <div key={group.label ?? 'top'} className="space-y-0.5">
            {expanded && group.label && (
              <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
            )}
            {group.items.map((item) => (
              <NavLink key={item.href} item={item} expanded={expanded} />
            ))}
          </div>
        ))}
      </nav>

      <div className="space-y-0.5 border-t border-border p-2">
        {isAdmin && <NavLink item={ADMIN_ITEM} expanded={expanded} />}
        <NavLink item={SETTINGS_ITEM} expanded={expanded} />
        <UserMenu expanded={expanded} />
      </div>
    </div>
  );
}

function NavLink({ item, expanded }: { item: NavItem; expanded: boolean }) {
  const active = isActive(usePathname(), item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={expanded ? undefined : item.label}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors',
        active
          ? 'bg-primary/10 font-medium text-primary'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground',
        !expanded && 'justify-center',
      )}
    >
      <Icon className="size-4 shrink-0" />
      {expanded && <span>{item.label}</span>}
    </Link>
  );
}
