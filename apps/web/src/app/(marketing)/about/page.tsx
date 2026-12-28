import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@ai-workspace/ui';
import { APP_NAME } from '@ai-workspace/shared';
import { MarketingHeader } from '@/components/layout/marketing-header';

export const metadata: Metadata = {
  title: 'About',
  description: 'Why AI Workspace Pro keeps chat, documents, and the board in one place.',
};

const surfaces = [
  {
    title: 'AI that knows the workspace',
    body: 'Chat streams in markdown, follows workspace memory, and can turn a reply into tasks. Ask searches projects, tasks, documents, and chats, then cites the records it used.',
  },
  {
    title: 'Work the team can see',
    body: 'Boards carry sprints, labels, comments, and time. The calendar shows due dates. Channels are for people, separate from AI threads, and updates arrive as they happen.',
  },
  {
    title: 'A record of what changed',
    body: 'Notifications collect invites, comments, and billing events. Settings keeps an activity list so a workspace can answer who moved a task and when.',
  },
];

const principles = [
  {
    title: 'One source of truth',
    body: 'A question, a document, and a task should not live in three products. The workspace is the place the team already has open.',
  },
  {
    title: 'Roles are explicit',
    body: 'Owners, managers, members, and guests do not share the same permissions. Billing, invites, and destructive actions stay with the people who should have them.',
  },
  {
    title: 'It degrades honestly',
    body: 'If the model provider is out of credits, chat says so and continues with a local draft. Production boots refuse weak secrets, and server errors stay out of the client response.',
  },
];

export default function AboutPage() {
  return (
    <main className="relative min-h-screen">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-200 via-background to-background dark:from-slate-800/50"
      />
      <MarketingHeader />

      <section className="mx-auto w-full max-w-6xl px-6 pb-16 pt-16">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">About</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold tracking-tight md:text-5xl">
          {APP_NAME} is the workspace a product team ships from
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
          Chat tools forget the board. Project tools forget the document. This product keeps AI,
          files, and the work itself in one place, with the permissions and billing a team expects.
        </p>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-4 px-6 pb-16 md:grid-cols-3">
        {surfaces.map((item) => (
          <article key={item.title} className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur">
            <h2 className="text-sm font-semibold">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
          </article>
        ))}
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-16">
        <h2 className="font-display text-2xl font-semibold tracking-tight">How we think about it</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {principles.map((item, index) => (
            <li key={item.title} className="rounded-xl border border-border/70 p-5">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                0{index + 1}
              </p>
              <h3 className="mt-2 text-sm font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-20">
        <div className="rounded-2xl border border-border/70 bg-foreground px-8 py-10 text-background">
          <h2 className="font-display text-3xl font-semibold tracking-tight">Open a workspace</h2>
          <p className="mt-2 max-w-lg text-sm text-background/70">
            Create an account, invite the people who need it, and set the AI memory the whole
            workspace should follow.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/register">
              <Button size="lg" variant="secondary">
                Get started
              </Button>
            </Link>
            <Link href="/pricing">
              <Button
                size="lg"
                variant="outline"
                className="border-background/30 bg-transparent text-background hover:bg-background/10 hover:text-background"
              >
                See plans
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
