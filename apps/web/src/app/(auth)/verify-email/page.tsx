'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

function VerifyEmail() {
  const token = useSearchParams().get('token');
  const started = useRef(false);
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed');

  useEffect(() => {
    // The token works once, so never send it twice.
    if (!token || started.current) return;
    started.current = true;
    authApi.verifyEmail(token).then(
      () => {
        const { user, setUser } = useAuthStore.getState();
        if (user) setUser({ ...user, emailVerified: true });
        setState('done');
      },
      () => setState('failed'),
    );
  }, [token]);

  return (
    <>
      <p className="mt-2 text-sm text-muted-foreground">
        {state === 'working' && 'Verifying…'}
        {state === 'done' && 'Your email is verified.'}
        {state === 'failed' &&
          'This link is invalid or expired. Send a new one from Settings, Security.'}
      </p>
      {state !== 'working' && (
        <Link href="/dashboard" className="mt-6 inline-block text-sm font-medium hover:underline">
          Continue
        </Link>
      )}
    </>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="rounded-2xl border border-border/80 bg-card/80 p-8 shadow-glass backdrop-blur-xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Verify email</h1>
      <Suspense>
        <VerifyEmail />
      </Suspense>
    </div>
  );
}
