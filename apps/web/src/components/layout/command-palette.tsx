'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { CalendarDays, FileText, FolderKanban, HelpCircle, LayoutDashboard, MessageSquare, MessagesSquare, Search, Shield, Sparkles, Wand2 } from 'lucide-react';
import { useUiStore } from '@/stores/ui-store';
import { useAuthStore } from '@/stores/auth-store';
import { searchApi } from '@/lib/api';
import { Input, cn } from '@ai-workspace/ui';

const quickLinks = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/chat', label: 'AI Chat', icon: MessageSquare },
  { href: '/studio', label: 'AI Studio', icon: Wand2 },
  { href: '/messages', label: 'Messages', icon: MessagesSquare },
  { href: '/settings/ai', label: 'AI memory', icon: Sparkles },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/ask', label: 'Ask the workspace', icon: HelpCircle },
];

export function CommandPalette() {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const workspace = useAuthStore((s) => s.workspace);
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{
    projects: Array<{ id: string; name: string }>;
    tasks: Array<{ id: string; title: string }>;
    documents: Array<{ id: string; title: string }>;
    chats: Array<{ id: string; title: string }>;
  } | null>(null);

  const allQuickLinks = useMemo(() => {
    const links = [...quickLinks];
    if (user?.platformRole === 'ADMIN' || user?.platformRole === 'SUPER_ADMIN') {
      links.push({ href: '/admin', label: 'Admin', icon: Shield });
    }
    return links;
  }, [user?.platformRole]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open || !workspace || query.trim().length < 2) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => {
      void searchApi.search(workspace.id, query).then((data) => {
        setResults(data as typeof results);
      });
    }, 200);
    return () => clearTimeout(t);
  }, [open, query, workspace]);

  const filteredQuick = useMemo(() => {
    const q = query.toLowerCase();
    return allQuickLinks.filter((l) => l.label.toLowerCase().includes(q) || !q);
  }, [query, allQuickLinks]);

  function go(href: string) {
    setOpen(false);
    setQuery('');
    router.push(href);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[15vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card shadow-glass"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="size-4 text-muted-foreground" />
              <Input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search or jump to…"
                className="border-0 shadow-none focus-visible:ring-0"
              />
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Navigate
              </p>
              {filteredQuick.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => go(item.href)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent',
                    )}
                  >
                    <Icon className="size-4 text-muted-foreground" />
                    {item.label}
                  </button>
                );
              })}

              {results && (
                <>
                  {results.projects.length > 0 && (
                    <>
                      <p className="mt-2 px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Projects
                      </p>
                      {results.projects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="flex w-full rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                          onClick={() => go(`/projects/${p.id}`)}
                        >
                          {p.name}
                        </button>
                      ))}
                    </>
                  )}
                  {results.chats.length > 0 && (
                    <>
                      <p className="mt-2 px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Chats
                      </p>
                      {results.chats.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="flex w-full rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                          onClick={() => go(`/chat/${c.id}`)}
                        >
                          {c.title}
                        </button>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
