import Link from 'next/link';
import {
  CalendarDays,
  CreditCard,
  FileText,
  FolderKanban,
  MessageSquare,
  MessagesSquare,
} from 'lucide-react';
import { Badge, buttonVariants, cn } from '@ai-workspace/ui';
import { BrandMark } from '@/components/layout/brand-mark';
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
  { title: 'Open a workspace', body: 'Invite the team and set the AI memory everyone should follow.' },
  { title: 'Ask or assign', body: 'Chat, search the workspace, or drop work onto the board.' },
  { title: 'Ship together', body: 'Comments, channels, and live presence keep the same source of truth.' },
];

const PREVIEW_COLUMNS = [
  {
    label: 'To do',
    dot: 'bg-muted-foreground',
    tasks: [
      { title: 'Invite the design team', fresh: true },
      { title: 'Index the launch spec', fresh: true },
    ],
  },
  { label: 'In progress', dot: 'bg-info', tasks: [{ title: 'Finalize pricing', fresh: true }] },
  { label: 'Done', dot: 'bg-success', tasks: [{ title: 'Pick a launch date', fresh: false }] },
];

export default function HomePage() {
  return (
    <main className="min-h-dvh">
      <MarketingHeader />

      <section className="mx-auto w-full max-w-6xl px-4 pt-16 sm:px-6 md:pt-24">
        <h1 className="max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl">
          Go from an answer to a finished board
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          Chat, documents, projects, and channels in one workspace. Ask a question, turn the reply
          into tasks, and keep the whole team on the same board.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/register" className={buttonVariants({ size: 'lg' })}>
            Start free
          </Link>
          <Link href="/login" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
            Sign in
          </Link>
        </div>

        <ProductPreview />
      </section>

      <section id="product" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
        <h2 className="font-display text-3xl font-semibold tracking-tight">Built for daily work</h2>
        <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title}>
                <Icon className="size-5 text-primary" />
                <h3 className="mt-3 font-semibold">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {feature.body}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="border-y border-border bg-card">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="font-display text-3xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  {i + 1}
                </span>
                <div>
                  <h3 className="mt-1 font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-6 px-4 py-20 sm:px-6 md:flex-row md:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">
            Open your first workspace
          </h2>
          <p className="mt-2 text-muted-foreground">
            The free plan includes three members and five projects.
          </p>
        </div>
        <Link href="/register" className={buttonVariants({ size: 'lg' })}>
          Create your workspace
        </Link>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <BrandMark className="size-6" />
          <Link href="/pricing" className="hover:text-foreground">
            Pricing
          </Link>
          <Link href="/about" className="hover:text-foreground">
            About
          </Link>
          <Link href="/login" className="hover:text-foreground">
            Sign in
          </Link>
        </div>
      </footer>
    </main>
  );
}

/** An illustration of the main flow: a chat reply on the left becomes cards on the right. */
function ProductPreview() {
  return (
    <div
      aria-hidden
      className="mt-14 grid overflow-hidden rounded-2xl border border-border bg-card shadow-glass md:grid-cols-[2fr_3fr]"
    >
      <div className="space-y-4 border-b border-border p-5 text-sm md:border-b-0 md:border-r md:p-6">
        <p className="ml-auto w-fit max-w-[85%] rounded-xl bg-primary/10 px-4 py-2.5">
          What is left before launch?
        </p>
        <div className="space-y-2 leading-relaxed">
          <p>Three things are still open:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Finalize pricing</li>
            <li>Index the launch spec</li>
            <li>Invite the design team</li>
          </ul>
        </div>
        <Badge tone="primary">3 tasks added to Launch</Badge>
      </div>
      <div className="grid grid-cols-3 gap-2 bg-background p-3 sm:gap-3 md:p-5">
        {PREVIEW_COLUMNS.map((column) => (
          <div key={column.label} className="min-h-52 rounded-xl bg-secondary/60 p-2">
            <p className="flex items-center gap-1.5 px-1 pb-2 pt-1 text-xs font-medium">
              <span className={cn('size-2 shrink-0 rounded-full', column.dot)} />
              <span className="truncate">{column.label}</span>
            </p>
            <div className="space-y-2">
              {column.tasks.map((task) => (
                <p
                  key={task.title}
                  className={cn(
                    'rounded-lg border bg-card p-2.5 text-xs font-medium leading-snug shadow-soft',
                    task.fresh ? 'border-primary/50' : 'border-border text-muted-foreground',
                  )}
                >
                  {task.title}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
