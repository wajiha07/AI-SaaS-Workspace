'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ListTodo, Sparkles } from 'lucide-react';
import { Skeleton, buttonVariants, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { dashboardApi } from '@/lib/api';
import {
  TASK_STATUS,
  documentStatus,
  formatBytes,
  isOverdue,
  plural,
  relativeTime,
  shortDate,
} from '@/lib/format';
import { PageHeader } from '@/components/layout/page';

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function pct(used: number, limit: number | null): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

const CARD = 'rounded-xl border border-border bg-card p-5 shadow-soft';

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
  const statuses = Object.keys(TASK_STATUS)
    .filter((status) => status !== 'CANCELED')
    .map((status) => ({ status, count: data?.tasksByStatus[status] ?? 0 }));
  const taskTotal = statuses.reduce((sum, item) => sum + item.count, 0);
  const usage = data?.aiUsageSeries ?? [];
  const hasUsage = usage.some((day) => day.tokens > 0);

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
      href: '/projects',
      hint: plural(data?.counts.openTasks ?? 0, 'open task'),
    },
    {
      label: 'AI chats',
      value: data?.counts.chats,
      href: '/chat',
      hint: `${data?.week.chatsCreated ?? 0} this week`,
    },
    {
      label: 'Documents',
      value: data?.counts.documents,
      href: '/documents',
      hint: `${data?.week.documentsAdded ?? 0} added this week`,
    },
    {
      label: 'Members',
      value: data?.counts.members,
      href: '/settings/workspace',
      hint: `${data?.workspace.plan ?? workspace?.plan ?? ''} plan`,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-4 md:p-8">
      <PageHeader
        title={`${greeting()}, ${user?.name?.split(' ')[0] ?? 'team'}`}
        description={
          data
            ? `${plural(data.counts.openTasks, 'open task')} in ${data.workspace.name}, ${data.week.tasksCompleted} finished this week`
            : 'Loading your workspace'
        }
      >
        <Link href="/chat" className={buttonVariants()}>
          <Sparkles />
          Open AI Chat
        </Link>
      </PageHeader>

      {dash.isError && (
        <p className="text-sm text-destructive" role="alert">
          Could not load the dashboard. Please try again.
        </p>
      )}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-soft lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Link
            key={kpi.label}
            href={kpi.href}
            className="bg-card p-4 transition-colors hover:bg-accent focus-visible:relative md:p-5"
          >
            <p className="text-sm text-muted-foreground">{kpi.label}</p>
            <div className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">
              {dash.isLoading ? <Skeleton className="h-9 w-12" /> : (kpi.value ?? 0)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{kpi.hint}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={cn(CARD, 'lg:col-span-2')}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">My open tasks</h2>
            <Link href="/projects" className="text-xs font-medium text-primary hover:underline">
              All projects
            </Link>
          </div>
          {dash.isLoading && <Skeleton className="mt-4 h-24 w-full" />}
          <ul className="-mx-2 mt-3">
            {(data?.myTasks ?? []).map((t) => (
              <li key={t.id}>
                <Link
                  href={`/projects/${t.project.id}`}
                  className="flex items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-accent"
                >
                  <span
                    title={TASK_STATUS[t.status]?.label}
                    className={cn('size-2 shrink-0 rounded-full', TASK_STATUS[t.status]?.dot)}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
                  <span className="hidden max-w-40 truncate text-xs text-muted-foreground sm:block">
                    {t.project.name}
                  </span>
                  {t.dueAt && (
                    <span
                      className={cn(
                        'shrink-0 text-xs text-muted-foreground',
                        isOverdue(t) && 'font-medium text-destructive',
                      )}
                    >
                      {isOverdue(t) ? 'Overdue, ' : ''}
                      {shortDate(t.dueAt)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          {data?.myTasks.length === 0 && (
            <div className="flex items-center gap-3 rounded-lg bg-secondary/60 p-4 text-sm text-muted-foreground">
              <ListTodo className="size-4 shrink-0" />
              Nothing is assigned to you. Open a task on a board to assign it to yourself.
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-sm font-semibold">Tasks by status</h2>
          {dash.isLoading ? (
            <Skeleton className="mt-4 h-40 w-full" />
          ) : (
            <>
              <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                {statuses
                  .filter((item) => item.count > 0)
                  .map((item) => (
                    <div
                      key={item.status}
                      className={TASK_STATUS[item.status]!.dot}
                      style={{ width: `${(item.count / taskTotal) * 100}%` }}
                    />
                  ))}
              </div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {statuses.map((item) => (
                  <li key={item.status} className="flex items-center gap-2.5">
                    <span className={cn('size-2 rounded-full', TASK_STATUS[item.status]!.dot)} />
                    <span className="flex-1">{TASK_STATUS[item.status]!.label}</span>
                    <span className="tabular-nums text-muted-foreground">{item.count}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className={cn(CARD, 'lg:col-span-2')}>
          <h2 className="text-sm font-semibold">AI tokens per day</h2>
          <p className="text-xs text-muted-foreground">Last 14 days</p>
          <div className="mt-4 h-48">
            {dash.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : hasUsage ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={usage} margin={{ left: 0, right: 0, top: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v: string) => shortDate(`${v}T00:00:00`)}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    width={40}
                    tickFormatter={formatTokens}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--accent))' }}
                    labelFormatter={(v: string) => shortDate(`${v}T00:00:00`)}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--popover))',
                      color: 'hsl(var(--popover-foreground))',
                      fontSize: 12,
                    }}
                    itemStyle={{ color: 'hsl(var(--popover-foreground))' }}
                  />
                  <Bar
                    dataKey="tokens"
                    name="Tokens"
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-full items-center justify-center rounded-lg bg-secondary/60 text-sm text-muted-foreground">
                No AI use in the last 14 days
              </p>
            )}
          </div>
          <div className="mt-5 grid gap-x-8 gap-y-3 border-t border-border pt-4 sm:grid-cols-2">
            <QuotaBar
              label="Tokens this month"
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

        <section className={CARD}>
          <h2 className="text-sm font-semibold">Activity</h2>
          <ul className="mt-4 space-y-3">
            {(data?.activity ?? []).slice(0, 7).map((a) => (
              <li key={a.id} className="text-sm">
                <p className="line-clamp-2 break-words">{a.summary}</p>
                <p className="text-xs text-muted-foreground">
                  {a.actor?.name ?? 'System'}, {relativeTime(a.createdAt)}
                </p>
              </li>
            ))}
          </ul>
          {data?.activity.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Changes to projects and tasks will show up here.
            </p>
          )}
        </section>

        <RecentBlock
          title="Recent projects"
          href="/projects"
          items={(data?.recentProjects ?? []).map((p) => ({
            id: p.id,
            href: `/projects/${p.id}`,
            label: p.name,
            meta: plural(p._count.tasks, 'task'),
          }))}
          empty="No projects yet."
          loading={dash.isLoading}
        />
        <RecentBlock
          title="Recent chats"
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
          title="Recent documents"
          href="/documents"
          items={(data?.recentDocuments ?? []).map((d) => ({
            id: d.id,
            href: `/documents/${d.id}`,
            label: d.title || d.fileName,
            meta: documentStatus(d.status).label,
          }))}
          empty="No documents yet."
          loading={dash.isLoading}
        />
      </div>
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
            percent >= 90 ? 'bg-destructive' : percent >= 70 ? 'bg-warning' : 'bg-primary',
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
    <section className={CARD}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Link href={href} className="text-xs font-medium text-primary hover:underline">
          View all
        </Link>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-20 w-full" />
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="-mx-2 mt-2">
          {items.slice(0, 4).map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-accent"
              >
                <span className="truncate">{item.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{item.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
