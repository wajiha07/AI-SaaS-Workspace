'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@ai-workspace/shared';
import { Button, Input, Label } from '@ai-workspace/ui';
import { authApi, workspaceApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { ApiError } from '@/lib/api-client';
import { motion } from 'framer-motion';

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const setWorkspace = useAuthStore((s) => s.setWorkspace);
  const [error, setError] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: 'demo@aiworkspace.pro', password: 'Password123!' },
  });

  async function finish(accessToken: string, user: Parameters<typeof setSession>[1]) {
    setSession(accessToken, user);
    const list = await workspaceApi.list();
    if (list[0]) setWorkspace(list[0]);
    router.replace('/dashboard');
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
      className="rounded-2xl border border-border/80 bg-card/80 p-8 shadow-glass backdrop-blur-xl"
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
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={loading || totpCode.length !== 6} onClick={() => void on2fa()}>
            Verify
          </Button>
        </div>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        No account?{' '}
        <Link href="/register" className="font-medium text-foreground hover:underline">
          Create one
        </Link>
      </p>
    </motion.div>
  );
}
