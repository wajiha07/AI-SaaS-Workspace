'use client';

import { useQuery } from '@tanstack/react-query';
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
import { Badge, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminAnalyticsPage() {
  const analytics = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () => adminApi.analytics(),
  });

  const d = analytics.data;
  const planData = Object.entries(d?.plans ?? {}).map(([plan, count]) => ({ plan, count }));

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft">
          <h2 className="text-sm font-medium">User signups</h2>
          <div className="mt-4 h-56">
            {analytics.isLoading ? (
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
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft">
          <h2 className="text-sm font-medium">Subscriptions by plan</h2>
          <div className="mt-4 h-56">
            {analytics.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={planData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="plan" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--card))',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="hsl(var(--foreground))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">Top workspaces by AI tokens</h2>
          <span className="text-xs text-muted-foreground">
            Platform total {d?.aiTokensUsedMonth?.toLocaleString() ?? 0}
          </span>
        </div>
        <ul className="mt-4 divide-y divide-border/50">
          {(d?.topWorkspacesByTokens ?? []).map((w, i) => (
            <li key={w.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-5 text-xs text-muted-foreground">{i + 1}</span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{w.name}</p>
                  <p className="text-xs text-muted-foreground">/{w.slug}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge>{w.plan}</Badge>
                <span className="font-medium">{w.aiTokensUsedMonth.toLocaleString()}</span>
              </div>
            </li>
          ))}
          {!analytics.isLoading && (d?.topWorkspacesByTokens.length ?? 0) === 0 && (
            <p className="py-4 text-sm text-muted-foreground">No usage yet.</p>
          )}
        </ul>
      </section>
    </div>
  );
}
