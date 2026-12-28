'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@ai-workspace/ui';

const links = [
  { href: '/settings/profile', label: 'Profile' },
  { href: '/settings/workspace', label: 'Workspace' },
  { href: '/settings/ai', label: 'AI memory' },
  { href: '/settings/billing', label: 'Billing' },
  { href: '/settings/security', label: 'Security' },
  { href: '/settings/notifications', label: 'Notifications' },
  { href: '/settings/activity', label: 'Activity' },
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:flex-row md:gap-10 md:p-8">
      <aside className="w-full shrink-0 md:w-48">
        <h1 className="font-display text-2xl font-semibold tracking-tight">Settings</h1>
        <nav aria-label="Settings" className="mt-4 flex gap-1 overflow-x-auto md:flex-col md:gap-0.5">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                'block shrink-0 rounded-md px-2.5 py-2 text-sm transition-colors',
                pathname === l.href
                  ? 'bg-primary/10 font-medium text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
