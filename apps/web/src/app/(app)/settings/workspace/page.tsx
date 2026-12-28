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
  const [role, setRole] = useState('MEMBER');
  const canInvite = workspace?.role === 'OWNER' || workspace?.role === 'MANAGER';

  const members = useQuery({
    queryKey: ['members', workspace?.id],
    queryFn: () => workspaceApi.members(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const invites = useQuery({
    queryKey: ['invites', workspace?.id],
    queryFn: () => workspaceApi.listInvites(workspace!.id),
    enabled: Boolean(workspace?.id && canInvite),
  });

  const invite = useMutation({
    mutationFn: () => workspaceApi.invite(workspace!.id, email.trim(), role),
    onSuccess: () => {
      setEmail('');
      void qc.invalidateQueries({ queryKey: ['invites', workspace?.id] });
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

      {canInvite && (
        <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft">
          <h3 className="text-sm font-medium">Invite member</h3>
          <div className="mt-3 flex gap-2">
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              aria-label="Email to invite"
            />
            <select
              className="h-10 rounded-md border border-border bg-background px-2 text-sm"
              aria-label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="MANAGER">Manager</option>
              <option value="MEMBER">Member</option>
              <option value="GUEST">Guest</option>
            </select>
            <Button
              disabled={!email.trim() || invite.isPending}
              onClick={() => invite.mutate()}
            >
              Invite
            </Button>
          </div>
          {invite.error && <p className="mt-3 text-sm text-destructive">{invite.error.message}</p>}
          {invite.data?.emailSent && (
            <p className="mt-3 text-sm text-muted-foreground">Invite sent to {invite.data.email}.</p>
          )}
          {invite.data?.inviteUrl && (
            <div className="mt-3 space-y-1 text-sm text-muted-foreground">
              <p>No email was sent. Share this link with {invite.data.email}:</p>
              <div className="flex gap-2">
                <Input readOnly value={invite.data.inviteUrl} aria-label="Invite link" />
                <Button
                  variant="outline"
                  onClick={() => void navigator.clipboard.writeText(invite.data.inviteUrl!)}
                >
                  Copy
                </Button>
              </div>
            </div>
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
      )}
    </div>
  );
}
