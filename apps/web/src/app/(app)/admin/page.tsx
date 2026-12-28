'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminOverviewPage() {
  const dash = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => adminApi.dashboard(),
  });

  const d = dash.data;
  const cards = [
    { label: 'Users', value: d?.users, href: '/admin/users' },
    { label: 'Workspaces', value: d?.workspaces, href: '/admin/workspaces' },
    { label: 'Active subs', value: d?.activeSubs, href: '/admin/subscriptions' },
    { label: 'AI tokens (mo)', value: d?.aiTokensUsedMonth?.toLocaleString(), href: '/admin/analytics' },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur transition hover:border-foreground/20"
          >
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight">
              {dash.isLoading ? <Skeleton className="h-8 w-16" /> : (c.value ?? 0)}
            </p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur lg:col-span-2">
          <h2 className="text-sm font-medium">Signups (30 days)</h2>
          <div className="mt-4 h-56">
            {dash.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={d?.signupSeries ?? []}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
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
                    dataKey="count"
                    stroke="hsl(var(--foreground))"
                    fill="hsl(var(--foreground))"
                    fillOpacity={0.12}
                    strokeWidth={1.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur">
          <h2 className="text-sm font-medium">Plan mix</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {['FREE', 'PRO', 'ENTERPRISE'].map((plan) => (
              <li key={plan} className="flex items-center justify-between">
                <Badge className="font-normal">{plan}</Badge>
                <span className="font-medium">{d?.plans?.[plan] ?? 0}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-2 border-t border-border/60 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Chats</dt>
              <dd>{d?.chats ?? 0}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Documents</dt>
              <dd>{d?.documents ?? 0}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">New users (30d)</dt>
              <dd>{d?.last30Days.newUsers ?? 0}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">New workspaces (30d)</dt>
              <dd>{d?.last30Days.newWorkspaces ?? 0}</dd>
            </div>
          </dl>
        </section>
      </div>
    </motion.div>
  );
}
