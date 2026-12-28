import Link from 'next/link';
import {
  CalendarDays,
  CreditCard,
  FileText,
  FolderKanban,
  MessageSquare,
  MessagesSquare,
} from 'lucide-react';
import { Button } from '@ai-workspace/ui';
import { MarketingHeader } from '@/components/layout/marketing-header';

const features = [
  {
    icon: MessageSquare,
    title: 'AI chat that streams',
    body: 'Markdown replies, memory, model choice, and a one-click path from an answer into tasks.',
  },
  {
    icon: FolderKanban,
    title: 'Boards that stay live',
    body: 'Kanban, sprints, labels, comments, and time tracking, with updates as teammates move work.',
  },
  {
    icon: FileText,
    title: 'Documents you can ask',
    body: 'Index a file, then question it. Answers come back with the passages they used.',
  },
  {
    icon: MessagesSquare,
    title: 'Team channels',
    body: 'A place for people, separate from AI threads. #general is ready in the demo workspace.',
  },
  {
    icon: CalendarDays,
    title: 'A calendar that matches the board',
    body: 'Due dates roll up across projects so the week is visible without leaving the workspace.',
  },
  {
    icon: CreditCard,
    title: 'Plans and usage',
    body: 'Free, Pro, and Enterprise limits, with Stripe checkout when you are ready to bill.',
  },
];

const steps = [
  { n: '01', title: 'Open a workspace', body: 'Invite the team and set the AI memory everyone should follow.' },
  { n: '02', title: 'Ask or assign', body: 'Chat, search the workspace, or drop work onto the board.' },
  { n: '03', title: 'Ship together', body: 'Comments, channels, and live presence keep the same source of truth.' },
];

export default function HomePage() {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-200 via-background to-background dark:from-slate-800/50"
      />

      <MarketingHeader />

      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 pb-20 pt-16 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">
            For product teams
          </p>
          <h1 className="max-w-xl font-display text-5xl font-semibold tracking-tight md:text-6xl">
            The AI workspace your team actually ships in
          </h1>
          <p className="mt-6 max-w-lg text-lg text-muted-foreground">
            Chat, documents, projects, and channels in one place. Ask the workspace, turn a reply
            into tasks, and keep everyone on the same board.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/register">
              <Button size="lg">Start free</Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline">
                Sign in
              </Button>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/80 p-3 shadow-soft backdrop-blur">
          <div className="flex overflow-hidden rounded-xl border border-border/70 bg-background">
            <div className="hidden w-36 shrink-0 border-r border-border/70 bg-card/60 p-3 sm:block">
              <p className="px-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Workspace
              </p>
              {['Dashboard', 'AI Chat', 'Ask', 'Projects'].map((item, i) => (
                <div
                  key={item}
                  className={`mt-1 rounded-md px-2 py-1.5 text-xs ${
                    i === 1 ? 'bg-foreground text-background' : 'text-muted-foreground'
                  }`}
                >
                  {item}
                </div>
              ))}
            </div>
            <div className="min-w-0 flex-1 p-4">
              <p className="text-xs text-muted-foreground">AI Chat · gpt-4o</p>
              <div className="mt-3 space-y-2">
                <div className="ml-8 rounded-lg bg-foreground px-3 py-2 text-xs text-background">
                  Turn the launch notes into a board.
                </div>
                <div className="rounded-lg border border-border/70 bg-card px-3 py-2 text-xs leading-relaxed">
                  Three tasks are ready: finalize pricing, index the spec, and invite the design
                  team.
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {['To do 4', 'Doing 2', 'Done 7'].map((col) => (
                  <div key={col} className="rounded-md border border-border/60 bg-card/50 px-2 py-2 text-[10px]">
                    {col}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="product" className="mx-auto w-full max-w-6xl px-6 pb-20">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Built for daily work</h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          The same surfaces you use after sign-in — not a slide that disappears on the next page.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.title}
                className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur"
              >
                <Icon className="size-4 text-muted-foreground" />
                <h3 className="mt-3 text-sm font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-20">
        <h2 className="font-display text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.n} className="rounded-xl border border-border/70 p-5">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">{step.n}</p>
              <h3 className="mt-2 text-sm font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-24">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-border/70 bg-foreground px-8 py-10 text-background md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight">Start in the demo workspace</h2>
            <p className="mt-2 max-w-md text-sm text-background/70">
              Sign in as the demo owner, or create your own workspace in a minute.
            </p>
          </div>
          <Link href="/register">
            <Button size="lg" variant="secondary">
              Create your workspace
            </Button>
          </Link>
        </div>
      </section>
    </main>
  );
}
