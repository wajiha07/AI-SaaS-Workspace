'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Input, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { workspaceApi } from '@/lib/api';

export default function WorkspaceSettingsPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const user = useAuthStore((s) => s.user);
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

  const refreshMembers = () => {
    void qc.invalidateQueries({ queryKey: ['members', workspace?.id] });
    void qc.invalidateQueries({ queryKey: ['project', workspace?.id] });
  };
  const changeRole = useMutation({
    mutationFn: (change: { userId: string; role: string }) =>
      workspaceApi.updateMemberRole(workspace!.id, change.userId, change.role),
    onSettled: refreshMembers,
  });
  const removeMember = useMutation({
    mutationFn: (userId: string) => workspaceApi.removeMember(workspace!.id, userId),
    onSettled: refreshMembers,
  });
  const isOwner = workspace?.role === 'OWNER';
  const memberError = changeRole.error ?? removeMember.error;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6 shadow-soft">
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

      <div className="rounded-xl border border-border bg-card p-6 shadow-soft">
        <h3 className="text-sm font-medium">Members</h3>
        {members.isLoading ? (
          <Skeleton className="mt-3 h-16 w-full" />
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {(members.data ?? []).map((m) => (
              <li key={m.user.id} className="flex min-h-9 flex-wrap items-center gap-2">
                <span className="mr-auto min-w-0 break-words">
                  {m.user.name}{' '}
                  <span className="text-muted-foreground">
                    ({m.user.email}){m.user.id === user?.id && ' · you'}
                  </span>
                </span>
                {/* Only an owner may change another owner, and nobody changes themselves here. */}
                {canInvite && m.user.id !== user?.id && (isOwner || m.role !== 'OWNER') ? (
                  <select
                    aria-label={`Role of ${m.user.name}`}
                    className="h-9 rounded-md border border-border bg-background px-2 text-sm"
                    value={
                      changeRole.isPending && changeRole.variables.userId === m.user.id
                        ? changeRole.variables.role
                        : m.role
                    }
                    disabled={changeRole.isPending}
                    onChange={(e) => {
                      const role = e.target.value;
                      if (
                        role === 'OWNER' &&
                        !window.confirm(
                          `Make ${m.user.name} an owner? Owners control billing and can change other owners.`,
                        )
                      ) {
                        return;
                      }
                      changeRole.mutate({ userId: m.user.id, role });
                    }}
                  >
                    {isOwner && <option value="OWNER">Owner</option>}
                    <option value="MANAGER">Manager</option>
                    <option value="MEMBER">Member</option>
                    <option value="GUEST">Guest</option>
                  </select>
                ) : (
                  <Badge>{m.role}</Badge>
                )}
                {canInvite && m.user.id !== user?.id && m.role !== 'OWNER' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    aria-label={`Remove ${m.user.name}`}
                    disabled={removeMember.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove ${m.user.name} from this workspace? Their open tasks become unassigned.`,
                        )
                      ) {
                        removeMember.mutate(m.user.id);
                      }
                    }}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {memberError && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {memberError.message}
          </p>
        )}
      </div>

      {canInvite && (
        <div className="rounded-xl border border-border bg-card p-6 shadow-soft">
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
