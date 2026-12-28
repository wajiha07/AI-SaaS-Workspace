'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Input, Skeleton } from '@ai-workspace/ui';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

const CARD = 'rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur';

export default function SecuritySettingsPage() {
  return (
    <div className="space-y-6">
      <EmailVerification />
      <TwoFactor />
      <Sessions />
    </div>
  );
}

function EmailVerification() {
  const user = useAuthStore((s) => s.user);
  const send = useMutation({ mutationFn: authApi.sendVerification });
  if (!user) return null;

  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Email</h2>
        <Badge>{user.emailVerified ? 'Verified' : 'Not verified'}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{user.email}</p>
      {!user.emailVerified && (
        <Button className="mt-4" size="sm" disabled={send.isPending} onClick={() => send.mutate()}>
          Send verification email
        </Button>
      )}
      {send.error && <p className="mt-2 text-sm text-destructive">{send.error.message}</p>}
      {send.data && !send.data.devToken && (
        <p className="mt-2 text-sm text-muted-foreground">Check your inbox for the link.</p>
      )}
      {send.data?.devToken && (
        <p className="mt-2 text-sm text-muted-foreground">
          Email is not configured on this server.{' '}
          <a className="underline" href={`/verify-email?token=${send.data.devToken}`}>
            Open the verification link
          </a>
        </p>
      )}
    </section>
  );
}

function TwoFactor() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [code, setCode] = useState('');
  const enabled = Boolean(user?.twoFactorEnabled);

  const setup = useMutation({ mutationFn: authApi.setup2fa });
  const submit = useMutation({
    mutationFn: () => (enabled ? authApi.disable2fa(code) : authApi.enable2fa(code)),
    onSuccess: () => {
      setCode('');
      setup.reset();
      if (user) setUser({ ...user, twoFactorEnabled: !enabled });
    },
  });

  const error = setup.error ?? submit.error;
  const needsCode = enabled || Boolean(setup.data);

  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Two-factor authentication</h2>
        <Badge>{enabled ? 'On' : 'Off'}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {enabled
          ? 'Enter a code from your authenticator app to turn this off.'
          : 'Ask for a code from an authenticator app when you sign in.'}
      </p>

      {!needsCode && (
        <Button className="mt-4" size="sm" disabled={setup.isPending} onClick={() => setup.mutate()}>
          Set up
        </Button>
      )}

      {setup.data && !enabled && (
        <div className="mt-4 space-y-2 text-sm">
          <p>Scan this with your authenticator app, then enter the code it shows.</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          <img src={setup.data.qrCodeDataUrl} alt="2FA QR code" className="rounded-md" />
          <p className="break-all text-xs text-muted-foreground">
            Or enter this key: <code>{setup.data.secret}</code>
          </p>
        </div>
      )}

      {needsCode && (
        <form
          className="mt-4 flex max-w-xs gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 6) submit.mutate();
          }}
        >
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Authentication code"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <Button type="submit" disabled={code.length !== 6 || submit.isPending}>
            {enabled ? 'Turn off' : 'Turn on'}
          </Button>
        </form>
      )}
      {error && <p className="mt-2 text-sm text-destructive">{error.message}</p>}
    </section>
  );
}

function Sessions() {
  const qc = useQueryClient();
  const router = useRouter();
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: authApi.sessions });
  const revoke = useMutation({
    mutationFn: authApi.revokeSession,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['sessions'] }),
  });
  const logoutAll = useMutation({
    mutationFn: authApi.logoutAll,
    onSuccess: () => {
      useAuthStore.getState().clear();
      router.replace('/login');
    },
  });
  const error = sessions.error ?? revoke.error ?? logoutAll.error;

  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Sessions</h2>
        <Button
          size="sm"
          variant="outline"
          disabled={logoutAll.isPending}
          onClick={() => logoutAll.mutate()}
        >
          Sign out everywhere
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        A revoked session stops working within 15 minutes.
      </p>
      {sessions.isLoading && <Skeleton className="mt-4 h-16 w-full" />}
      <ul className="mt-4 space-y-3 text-sm">
        {(sessions.data ?? []).map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate">{s.userAgent ?? 'Unknown device'}</p>
              <p className="text-xs text-muted-foreground">
                {s.ipAddress ?? 'Unknown address'} · {new Date(s.createdAt).toLocaleString()}
              </p>
            </div>
            {s.current ? (
              <Badge>This device</Badge>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                disabled={revoke.isPending}
                onClick={() => revoke.mutate(s.id)}
              >
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-destructive">{error.message}</p>}
    </section>
  );
}
