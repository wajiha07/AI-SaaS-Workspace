'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Input, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { projectApi } from '@/lib/api';

export default function ProjectsPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [name, setName] = useState('');

  const projects = useQuery({
    queryKey: ['projects', workspace?.id],
    queryFn: () => projectApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const create = useMutation({
    mutationFn: () => projectApi.create(workspace!.id, name),
    onSuccess: () => {
      setName('');
      void qc.invalidateQueries({ queryKey: ['projects', workspace?.id] });
    },
  });

  return (
    <div className="flex-1 p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">Boards and tasks for your team</p>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <Input
            placeholder="New project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-56"
          />
          <Button type="submit" disabled={!name.trim() || create.isPending}>
            <Plus className="size-4" />
            Create
          </Button>
        </form>
      </div>

      {create.error && <p className="mt-3 text-sm text-destructive">{create.error.message}</p>}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {projects.isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}
        {(projects.data ?? []).map((p) => (
          <Link
            key={p.id}
            href={`/projects/${p.id}`}
            className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft backdrop-blur transition hover:border-foreground/20"
          >
            <h2 className="font-medium">{p.name}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {p.description || 'No description'}
            </p>
            <p className="mt-4 text-xs text-muted-foreground">{p._count.tasks} tasks</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
