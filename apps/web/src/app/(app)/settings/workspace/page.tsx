'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Input, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { workspaceApi } from '@/lib/api';

export default function WorkspaceSettingsPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [acceptToken, setAcceptToken] = useState('');

  const members = useQuery({
    queryKey: ['members', workspace?.id],
    queryFn: () => workspaceApi.members(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const invites = useQuery({
    queryKey: ['invites', workspace?.id],
    queryFn: () => workspaceApi.listInvites(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const invite = useMutation({
    mutationFn: () => workspaceApi.invite(workspace!.id, email, 'MEMBER'),
    onSuccess: (data) => {
      setInviteToken(data.inviteToken ?? null);
      setEmail('');
      void qc.invalidateQueries({ queryKey: ['invites', workspace?.id] });
    },
  });

  const accept = useMutation({
    mutationFn: () => workspaceApi.acceptInvite(acceptToken),
    onSuccess: () => {
      setAcceptToken('');
      void qc.invalidateQueries({ queryKey: ['members'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur">
        <h2 className="text-lg font-semibold">Workspace</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Name</dt>
            <dd>{workspace?.name}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Slug</dt>
            <dd>{workspace?.slug}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Your role</dt>
            <dd>
              <Badge>{workspace?.role}</Badge>
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Plan</dt>
            <dd>
              <Badge>{workspace?.plan}</Badge>
            </dd>
          </div>
        </dl>
      </div>

      <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
        <h3 className="text-sm font-medium">Members</h3>
        {members.isLoading ? (
          <Skeleton className="mt-3 h-16 w-full" />
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {(members.data ?? []).map((m) => (
              <li key={m.user.id} className="flex justify-between">
                <span>
                  {m.user.name}{' '}
                  <span className="text-muted-foreground">({m.user.email})</span>
                </span>
                <Badge>{m.role}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
        <h3 className="text-sm font-medium">Invite member</h3>
        <div className="mt-3 flex gap-2">
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="colleague@company.com"
          />
          <Button
            disabled={!email.trim() || invite.isPending}
            onClick={() => invite.mutate()}
          >
            Invite
          </Button>
        </div>
        {inviteToken && (
          <p className="mt-3 break-all text-xs text-muted-foreground">
            Dev invite token (share once): {inviteToken}
          </p>
        )}
        {(invites.data?.length ?? 0) > 0 && (
          <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
            {invites.data!.map((i) => (
              <li key={i.id}>
                {i.email} · {i.role} · expires {new Date(i.expiresAt).toLocaleDateString()}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
        <h3 className="text-sm font-medium">Accept invite</h3>
        <div className="mt-3 flex gap-2">
          <Input
            value={acceptToken}
            onChange={(e) => setAcceptToken(e.target.value)}
            placeholder="Paste invite token"
          />
          <Button
            variant="outline"
            disabled={!acceptToken.trim() || accept.isPending}
            onClick={() => accept.mutate()}
          >
            Accept
          </Button>
        </div>
        {accept.isSuccess && (
          <p className="mt-2 text-xs text-emerald-700">Joined workspace successfully.</p>
        )}
      </div>
    </div>
  );
}
