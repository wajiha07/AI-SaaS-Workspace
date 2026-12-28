'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Building2,
  Flag,
  Megaphone,
  CreditCard,
  Receipt,
  ScrollText,
  BarChart3,
  Settings,
} from 'lucide-react';
import { cn } from '@ai-workspace/ui';
import { AdminGate } from '@/components/providers/admin-gate';

const links = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/workspaces', label: 'Workspaces', icon: Building2 },
  { href: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { href: '/admin/payments', label: 'Payments', icon: Receipt },
  { href: '/admin/feature-flags', label: 'Feature flags', icon: Flag },
  { href: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/admin/logs', label: 'Audit logs', icon: ScrollText },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <AdminGate>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-border px-6 py-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Platform
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Admin</h1>
          <nav className="mt-4 flex gap-1 overflow-x-auto pb-1">
            {links.map((link) => {
              const active = link.exact
                ? pathname === link.href
                : pathname === link.href || pathname.startsWith(`${link.href}/`);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                    active
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </AdminGate>
  );
}
