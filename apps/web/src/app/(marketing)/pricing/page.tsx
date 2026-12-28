import type { Metadata } from 'next';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Button } from '@ai-workspace/ui';
import { PLAN_LIMITS } from '@ai-workspace/shared';
import { MarketingHeader } from '@/components/layout/marketing-header';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Free, Pro, and Enterprise limits for AI Workspace Pro.',
};

function quota(value: number) {
  return Number.isFinite(value) ? value.toLocaleString() : 'Unlimited';
}

function storage(mb: number) {
  if (!Number.isFinite(mb)) return 'Unlimited';
  if (mb >= 1000) return `${Math.round(mb / 1000)} GB`;
  return `${mb} MB`;
}

const shared = [
  'Streaming AI chat with workspace memory',
  'Ask the workspace, with cited sources',
  'Document upload and per-file Q&A',
  'Kanban, sprints, labels, comments, and time tracking',
  'Team channels, calendar, and notifications',
  'Google and GitHub sign-in when configured',
];

const plans = [
  {
    name: 'Free',
    price: '$0',
    period: 'to start',
    blurb: 'A full workspace for a small team finding its rhythm.',
    limits: PLAN_LIMITS.FREE,
    cta: 'Create a free workspace',
    href: '/register',
    featured: false,
  },
  {
    name: 'Pro',
    price: 'Stripe',
    period: 'billed in the app',
    blurb: 'The same product, with room for a real product team.',
    limits: PLAN_LIMITS.PRO,
    cta: 'Start and upgrade',
    href: '/register',
    featured: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: 'on your Stripe price',
    blurb: 'Unlimited quotas for a company that already knows the workflow.',
    limits: PLAN_LIMITS.ENTERPRISE,
    cta: 'Create a workspace',
    href: '/register',
    featured: false,
  },
];

const questions = [
  {
    q: 'When do I pay?',
    a: 'Free stays free. Pro and Enterprise checkout runs from Settings → Billing after you sign in, using the Stripe prices configured for this deployment.',
  },
  {
    q: 'What counts against the AI quota?',
    a: 'Chat, studio, task extraction, and Ask the workspace all draw from the monthly token allowance. When the allowance is used up, new AI calls wait until the next period.',
  },
  {
    q: 'Can guests see everything?',
    a: 'No. Owners, managers, members, and guests get different permissions. Guests can read the workspace, documents, and chats they are allowed to open.',
  },
];

export default function PricingPage() {
  return (
    <main className="relative min-h-screen">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-200 via-background to-background dark:from-slate-800/50"
      />
      <MarketingHeader />

      <section className="mx-auto w-full max-w-6xl px-6 pb-16 pt-16">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">Pricing</p>
        <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Limits that match the size of the team
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          Every plan includes the workspace. Quotas change with the tier, and billing is completed
          inside the app.
        </p>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-4 px-6 pb-16 lg:grid-cols-3">
        {plans.map((plan) => (
          <article
            key={plan.name}
            className={`flex flex-col rounded-2xl border p-6 ${
              plan.featured
                ? 'border-foreground bg-foreground text-background shadow-soft'
                : 'border-border/70 bg-card/70 shadow-soft backdrop-blur'
            }`}
          >
            <h2 className="text-lg font-semibold">{plan.name}</h2>
            <p className={`mt-4 font-display text-4xl font-semibold tracking-tight`}>{plan.price}</p>
            <p className={`mt-1 text-sm ${plan.featured ? 'text-background/70' : 'text-muted-foreground'}`}>
              {plan.period}
            </p>
            <p className={`mt-4 text-sm ${plan.featured ? 'text-background/80' : 'text-muted-foreground'}`}>
              {plan.blurb}
            </p>
            <ul className="mt-6 space-y-2 text-sm">
              <li>{quota(plan.limits.members)} members</li>
              <li>{quota(plan.limits.workspaces)} workspaces</li>
              <li>{quota(plan.limits.projects)} projects</li>
              <li>{quota(plan.limits.aiTokensPerMonth)} AI tokens / month</li>
              <li>{storage(plan.limits.storageMb)} storage</li>
            </ul>
            <Link href={plan.href} className="mt-8">
              <Button
                className="w-full"
                variant={plan.featured ? 'secondary' : 'default'}
              >
                {plan.cta}
              </Button>
            </Link>
          </article>
        ))}
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-16">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Included on every plan</h2>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {shared.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-20">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Questions</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {questions.map((item) => (
            <article key={item.q} className="rounded-xl border border-border/70 p-5">
              <h3 className="text-sm font-semibold">{item.q}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
