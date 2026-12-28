'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FolderKanban,
  FileText,
  MessageSquare,
  Users,
  ListTodo,
  Bell,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { Badge, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { dashboardApi } from '@/lib/api';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function pct(used: number, limit: number | null): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

const STATUS_LABELS: Record<string, string> = {
  BACKLOG: 'Backlog',
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  DONE: 'Done',
  CANCELED: 'Canceled',
};

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const workspace = useAuthStore((s) => s.workspace);

  const dash = useQuery({
    queryKey: ['dashboard', workspace?.id],
    queryFn: () => dashboardApi.overview(workspace!.id),
    enabled: Boolean(workspace?.id),
    refetchInterval: 60_000,
  });

  const data = dash.data;
  const taskChart = Object.entries(data?.tasksByStatus ?? {})
    .filter(([k]) => k !== 'CANCELED')
    .map(([status, count]) => ({
      status: STATUS_LABELS[status] ?? status,
      count,
    }));

  const tokenPct = pct(
    data?.usage.aiTokensUsedMonth ?? 0,
    data?.usage.aiTokensLimit ?? null,
  );
  const storagePct = pct(
    data?.usage.storageUsedBytes ?? 0,
    data?.usage.storageLimitBytes ?? null,
  );

  const kpis = [
    {
      label: 'Projects',
      value: data?.counts.projects,
      icon: FolderKanban,
      href: '/projects',
      hint: `${data?.counts.openTasks ?? 0} open tasks`,
    },
    {
      label: 'AI chats',
      value: data?.counts.chats,
      icon: MessageSquare,
      href: '/chat',
      hint: `${data?.week.chatsCreated ?? 0} this week`,
    },
    {
      label: 'Documents',
      value: data?.counts.documents,
      icon: FileText,
      href: '/documents',
      hint: `${data?.week.documentsAdded ?? 0} added this week`,
    },
    {
      label: 'Members',
      value: data?.counts.members,
      icon: Users,
      href: '/settings/workspace',
      hint: data?.workspace.plan ?? '—',
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8">
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Workspace overview</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              {user?.name?.split(' ')[0] ?? 'Team'}, here&apos;s today
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {workspace && (
              <Badge>
                {workspace.name} · {data?.workspace.plan ?? workspace.role}
              </Badge>
            )}
            {(data?.unreadNotifications ?? 0) > 0 && (
              <Badge className="gap-1">
                <Bell className="size-3" />
                {data!.unreadNotifications} unread
              </Badge>
            )}
            <Link
              href="/chat"
              className="inline-flex h-8 items-center justify-center gap-2 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground shadow-soft hover:opacity-90"
            >
              <Sparkles className="size-3.5" />
              New chat
            </Link>
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Link
                  href={s.href}
                  className="block rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur transition hover:border-foreground/20"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">{s.label}</p>
                    <Icon className="size-4 text-muted-foreground" />
                  </div>
                  <div className="mt-3 text-2xl font-semibold tracking-tight">
                    {dash.isLoading ? <Skeleton className="h-8 w-12" /> : (s.value ?? 0)}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{s.hint}</p>
                </Link>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur xl:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">AI token usage (14 days)</h2>
              <span className="text-xs text-muted-foreground">
                {formatTokens(data?.usage.aiTokensUsedMonth ?? 0)}
                {data?.usage.aiTokensLimit != null
                  ? ` / ${formatTokens(data.usage.aiTokensLimit)}`
                  : ' used'}
              </span>
            </div>
            <div className="mt-4 h-52">
              {dash.isLoading ? (
                <Skeleton className="h-full w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.aiUsageSeries ?? []}>
                    <defs>
                      <linearGradient id="tokenFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="currentColor" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v: string) => v.slice(5)}
                      tick={{ fontSize: 11 }}
                      className="text-muted-foreground"
                    />
                    <YAxis tick={{ fontSize: 11 }} width={36} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid hsl(var(--border))',
                        background: 'hsl(var(--card))',
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="tokens"
                      stroke="hsl(var(--foreground))"
                      fill="url(#tokenFill)"
                      strokeWidth={1.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="mt-4 space-y-3">
              <QuotaBar
                label="AI tokens"
                percent={tokenPct}
                detail={
                  data?.usage.aiTokensLimit != null
                    ? `${formatTokens(data.usage.aiTokensUsedMonth)} of ${formatTokens(data.usage.aiTokensLimit)}`
                    : `${formatTokens(data?.usage.aiTokensUsedMonth ?? 0)} (unlimited)`
                }
              />
              <QuotaBar
                label="Storage"
                percent={storagePct}
                detail={
                  data?.usage.storageLimitBytes != null
                    ? `${formatBytes(data.usage.storageUsedBytes)} of ${formatBytes(data.usage.storageLimitBytes)}`
                    : formatBytes(data?.usage.storageUsedBytes ?? 0)
                }
              />
            </div>
          </section>

          <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Tasks by status</h2>
              <span className="text-xs text-muted-foreground">
                {data?.week.tasksCompleted ?? 0} done this week
              </span>
            </div>
            <div className="mt-4 h-52">
              {dash.isLoading ? (
                <Skeleton className="h-full w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={taskChart} layout="vertical" margin={{ left: 8, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis
                      type="category"
                      dataKey="status"
                      width={78}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid hsl(var(--border))',
                        background: 'hsl(var(--card))',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" fill="hsl(var(--foreground))" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-medium">
                <ListTodo className="size-4" /> My open tasks
              </h2>
              <Link href="/projects" className="text-xs text-muted-foreground hover:text-foreground">
                All projects
              </Link>
            </div>
            <ul className="mt-4 space-y-2">
              {(data?.myTasks ?? []).map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/projects/${t.project.id}`}
                    className="flex items-start justify-between gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{t.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {t.project.name} · {STATUS_LABELS[t.status] ?? t.status}
                      </p>
                    </div>
                    {t.dueAt && (
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {new Date(t.dueAt).toLocaleDateString()}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
              {!dash.isLoading && (data?.myTasks.length ?? 0) === 0 && (
                <p className="px-2 text-sm text-muted-foreground">No tasks assigned to you.</p>
              )}
            </ul>
          </section>

          <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Recent</h2>
            </div>
            <div className="mt-4 space-y-4">
              <RecentBlock
                title="Projects"
                href="/projects"
                items={(data?.recentProjects ?? []).map((p) => ({
                  id: p.id,
                  href: `/projects/${p.id}`,
                  label: p.name,
                  meta: `${p._count.tasks} tasks`,
                }))}
                empty="No projects yet."
                loading={dash.isLoading}
              />
              <RecentBlock
                title="Chats"
                href="/chat"
                items={(data?.recentChats ?? []).map((c) => ({
                  id: c.id,
                  href: `/chat/${c.id}`,
                  label: c.title,
                  meta: relativeTime(c.lastMessageAt ?? c.updatedAt),
                }))}
                empty="No chats yet."
                loading={dash.isLoading}
              />
              <RecentBlock
                title="Documents"
                href="/documents"
                items={(data?.recentDocuments ?? []).map((d) => ({
                  id: d.id,
                  href: `/documents/${d.id}`,
                  label: d.title || d.fileName,
                  meta: d.status,
                }))}
                empty="No documents yet."
                loading={dash.isLoading}
              />
            </div>
          </section>

          <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur">
            <h2 className="text-sm font-medium">Activity</h2>
            <ul className="mt-4 space-y-3">
              {(data?.activity ?? []).map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <div className="mt-1 size-2 shrink-0 rounded-full bg-foreground/40" />
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground/90">{a.summary}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.actor?.name ?? 'System'} · {relativeTime(a.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
              {!dash.isLoading && (data?.activity.length ?? 0) === 0 && (
                <p className="text-sm text-muted-foreground">
                  Activity will appear as the team updates projects and tasks.
                </p>
              )}
            </ul>

            <div className="mt-6 grid grid-cols-2 gap-2">
              <QuickLink href="/projects" label="Projects" />
              <QuickLink href="/chat" label="AI Chat" />
              <QuickLink href="/documents" label="Documents" />
              <QuickLink href="/settings/billing" label="Billing" />
            </div>
          </section>
        </div>
      </motion.div>
    </div>
  );
}

function QuotaBar({
  label,
  percent,
  detail,
}: {
  label: string;
  percent: number;
  detail: string;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span>{detail}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            percent >= 90 ? 'bg-red-600' : percent >= 70 ? 'bg-amber-600' : 'bg-foreground',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function RecentBlock({
  title,
  href,
  items,
  empty,
  loading,
}: {
  title: string;
  href: string;
  items: Array<{ id: string; href: string; label: string; meta: string }>;
  empty: string;
  loading: boolean;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title}
        </p>
        <Link href={href} className="text-[10px] text-muted-foreground hover:text-foreground">
          View
        </Link>
      </div>
      {loading ? (
        <Skeleton className="h-12 w-full" />
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {items.slice(0, 3).map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-accent"
              >
                <span className="truncate">{item.label}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">{item.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuickLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-xs hover:bg-accent"
    >
      {label}
      <ArrowUpRight className="size-3.5 text-muted-foreground" />
    </Link>
  );
}
