'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@ai-workspace/ui';
import { workspaceApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

function AcceptInvite() {
  const router = useRouter();
  const token = useSearchParams().get('token');
  const user = useAuthStore((s) => s.user);
  const setWorkspace = useAuthStore((s) => s.setWorkspace);
  // The stored session is only known in the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const accept = useMutation({
    mutationFn: async () => {
      const joined = await workspaceApi.acceptInvite(token!);
      const list = await workspaceApi.list();
      return list.find((w) => w.id === joined.workspaceId) ?? null;
    },
    onSuccess: (workspace) => {
      if (workspace) setWorkspace(workspace);
      router.replace('/dashboard');
    },
  });

  if (!mounted) return null;
  if (!token) {
    return <p className="mt-2 text-sm text-destructive">This invite link is incomplete.</p>;
  }

  if (!user) {
    const next = encodeURIComponent(`/invite?token=${token}`);
    return (
      <>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in or create an account with the email address that was invited.
        </p>
        <div className="mt-6 flex gap-4 text-sm font-medium">
          <Link href={`/login?next=${next}`} className="hover:underline">
            Sign in
          </Link>
          <Link href={`/register?next=${next}`} className="hover:underline">
            Create account
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="mt-2 text-sm text-muted-foreground">You are signed in as {user.email}.</p>
      {accept.error && <p className="mt-3 text-sm text-destructive">{accept.error.message}</p>}
      <Button
        className="mt-6 w-full"
        disabled={accept.isPending || accept.isSuccess}
        onClick={() => accept.mutate()}
      >
        Accept invite
      </Button>
    </>
  );
}

export default function InvitePage() {
  return (
    <div className="rounded-2xl border border-border/80 bg-card/80 p-8 shadow-glass backdrop-blur-xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Join a workspace</h1>
      <Suspense>
        <AcceptInvite />
      </Suspense>
    </div>
  );
}
