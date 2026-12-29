'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@ai-workspace/shared';
import { Button, Input, Label } from '@ai-workspace/ui';
import type { PublicUser } from '@ai-workspace/shared';
import { authApi } from '@/lib/api';
import { API_URL, ApiError } from '@/lib/api-client';
import { safeNext, startSession } from '@/lib/session';
import { motion } from 'framer-motion';

const NEXT_KEY = 'awp-login-next';

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const oauthHandled = useRef(false);
  const [providers, setProviders] = useState({ google: false, github: false });
  const [error, setError] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    // The seeded demo account, for local development only.
    defaultValues:
      process.env.NODE_ENV === 'production'
        ? { email: '', password: '' }
        : { email: 'demo@aiworkspace.pro', password: 'Password123!' },
  });

  useEffect(() => {
    authApi.providers().then(setProviders, () => undefined);
  }, []);

  // Coming back from Google/GitHub: either signed in (refresh cookie set) or 2FA is needed.
  useEffect(() => {
    if (oauthHandled.current) return;
    const challenge = new URLSearchParams(window.location.hash.slice(1)).get('challenge');
    if (challenge) {
      oauthHandled.current = true;
      window.history.replaceState(null, '', '/login');
      setChallengeToken(challenge);
    } else if (params.get('oauth')) {
      oauthHandled.current = true;
      setLoading(true);
      authApi
        .refresh()
        .then((res) => finish(res.accessToken, res.user))
        .catch(() => setError('Sign-in failed. Please try again.'))
        .finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per redirect
  }, [params]);

  async function finish(accessToken: string, user: PublicUser) {
    await startSession(accessToken, user);
    // The OAuth round trip loses the query string, so `next` is kept in session storage.
    const target = safeNext(next ?? sessionStorage.getItem(NEXT_KEY));
    sessionStorage.removeItem(NEXT_KEY);
    router.replace(target);
  }

  function startOAuth(provider: 'google' | 'github') {
    if (next) sessionStorage.setItem(NEXT_KEY, next);
    window.location.href = `${API_URL}/auth/${provider}`;
  }

  async function onSubmit(values: LoginInput) {
    setError(null);
    setLoading(true);
    try {
      const res = await authApi.login(values.email, values.password);
      if ('requires2fa' in res) {
        setChallengeToken(res.challengeToken);
        return;
      }
      await finish(res.accessToken, res.user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function on2fa() {
    if (!challengeToken || totpCode.length !== 6) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.complete2fa(challengeToken, totpCode);
      await finish(res.accessToken, res.user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Invalid code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-border bg-card p-8 shadow-glass"
    >
      <h1 className="font-display text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to AI Workspace Pro</p>

      {!challengeToken ? (
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" {...form.register('email')} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
                Forgot?
              </Link>
            </div>
            <Input id="password" type="password" {...form.register('password')} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </Button>
          {(providers.google || providers.github) && (
            <div className="space-y-2 border-t border-border pt-4">
              {providers.google && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => startOAuth('google')}
                >
                  Continue with Google
                </Button>
              )}
              {providers.github && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => startOAuth('github')}
                >
                  Continue with GitHub
                </Button>
              )}
            </div>
          )}
        </form>
      ) : (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app.</p>
          <Input
            inputMode="numeric"
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            aria-label="Authentication code"
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={loading || totpCode.length !== 6} onClick={() => void on2fa()}>
            Verify
          </Button>
        </div>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        No account?{' '}
        <Link
          href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
          className="font-medium text-foreground hover:underline">
          Create one
        </Link>
      </p>
    </motion.div>
  );
}
