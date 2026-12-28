import Link from 'next/link';
import { Button } from '@ai-workspace/ui';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-md text-center">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">404</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
          That page is not in this workspace
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          The link may be old, or the page may belong to another workspace.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/">
            <Button variant="outline">Home</Button>
          </Link>
          <Link href="/dashboard">
            <Button>Open the app</Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
