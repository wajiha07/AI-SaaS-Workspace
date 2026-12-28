import {
  CalendarDays,
  FileText,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  MessagesSquare,
  Search,
  Settings,
  Shield,
  Wand2,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_GROUPS: Array<{ label: string | null; items: NavItem[] }> = [
  { label: null, items: [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Work',
    items: [
      { href: '/projects', label: 'Projects', icon: FolderKanban },
      { href: '/calendar', label: 'Calendar', icon: CalendarDays },
      { href: '/documents', label: 'Documents', icon: FileText },
      { href: '/messages', label: 'Messages', icon: MessagesSquare },
    ],
  },
  {
    label: 'AI',
    items: [
      { href: '/chat', label: 'AI Chat', icon: MessageSquare },
      { href: '/ask', label: 'Ask', icon: HelpCircle },
      { href: '/studio', label: 'AI Studio', icon: Wand2 },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = { href: '/settings', label: 'Settings', icon: Settings };
export const ADMIN_ITEM: NavItem = { href: '/admin', label: 'Admin', icon: Shield };

const TITLED = [
  ...NAV_GROUPS.flatMap((group) => group.items),
  SETTINGS_ITEM,
  ADMIN_ITEM,
  { href: '/search', label: 'Search', icon: Search },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function pageTitle(pathname: string): string {
  if (isActive(pathname, '/notifications')) return 'Notifications';
  return TITLED.find((item) => isActive(pathname, item.href))?.label ?? '';
}
