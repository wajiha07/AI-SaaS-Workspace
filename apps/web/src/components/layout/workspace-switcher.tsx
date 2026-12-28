'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import type { WorkspaceSummary } from '@ai-workspace/shared';
import { Button, Input, cn } from '@ai-workspace/ui';
import { workspaceApi } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';

export function WorkspaceSwitcher() {
  const router = useRouter();
  const qc = useQueryClient();
  const workspace = useAuthStore((s) => s.workspace);
  const setWorkspace = useAuthStore((s) => s.setWorkspace);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  const list = useQuery({ queryKey: ['workspaces'], queryFn: workspaceApi.list, enabled: open });

  const create = useMutation({
    mutationFn: () => workspaceApi.create(name.trim()),
    onSuccess: (created) => {
      setName('');
      void qc.invalidateQueries({ queryKey: ['workspaces'] });
      select(created);
    },
  });

  function select(next: WorkspaceSummary) {
    setOpen(false);
    if (next.id === workspace?.id) return;
    setWorkspace(next);
    // The open page may show a project or chat from the previous workspace.
    router.push('/dashboard');
  }

  return (
    <div
      className="relative px-2 pb-2"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label="Switch workspace"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-left text-sm font-medium hover:bg-accent"
      >
        <span className="flex-1 truncate">{workspace?.name ?? 'Choose a workspace'}</span>
        <ChevronsUpDown className="size-3.5 text-muted-foreground" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-2 z-20 mt-1 rounded-md border border-border bg-popover p-1 shadow-glass">
            {list.isLoading && <p className="px-2 py-1.5 text-xs text-muted-foreground">Loading…</p>}
            {(list.data ?? []).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => select(w)}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
              >
                <span className="flex-1 truncate">{w.name}</span>
                <Check className={cn('size-3.5 text-primary', w.id !== workspace?.id && 'invisible')} />
              </button>
            ))}
            <form
              className="mt-1 flex gap-1 border-t border-border p-1 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim().length >= 2) create.mutate();
              }}
            >
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="New workspace"
                aria-label="New workspace name"
                className="h-8 text-xs"
              />
              <Button
                type="submit"
                size="icon"
                variant="outline"
                className="size-8 shrink-0"
                aria-label="Create workspace"
                disabled={name.trim().length < 2 || create.isPending}
              >
                <Plus className="size-3.5" />
              </Button>
            </form>
            {create.error && (
              <p className="px-2 pb-1 text-xs text-destructive">{create.error.message}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
