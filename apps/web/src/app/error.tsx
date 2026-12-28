'use client';

import { useEffect } from 'react';
import { Button } from '@ai-workspace/ui';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-md text-center">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Something went wrong
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
          This page hit an unexpected error
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {error.digest ? `Reference ${error.digest}. ` : ''}
          Try again, or go back to the workspace.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => reset()}>Try again</Button>
          <Button variant="outline" onClick={() => (window.location.href = '/dashboard')}>
            Dashboard
          </Button>
        </div>
      </div>
    </main>
  );
}
