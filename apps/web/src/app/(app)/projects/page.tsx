'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { Button, Input, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { projectApi } from '@/lib/api';
import { plural } from '@/lib/format';
import { EmptyState, PageHeader } from '@/components/layout/page';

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
    <div className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
      <PageHeader title="Projects" description="Boards and tasks for your team">
        <form
          className="flex w-full gap-2 sm:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <Input
            placeholder="New project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="New project name"
            className="sm:w-56"
          />
          <Button type="submit" disabled={!name.trim() || create.isPending}>
            <Plus className="size-4" />
            Create
          </Button>
        </form>
      </PageHeader>

      {create.error && <p className="mt-3 text-sm text-destructive">{create.error.message}</p>}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {projects.isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}
        {(projects.data ?? []).map((p) => (
          <Link
            key={p.id}
            href={`/projects/${p.id}`}
            className="group flex min-h-32 flex-col rounded-xl border border-border bg-card p-5 shadow-soft transition-colors hover:border-primary/40"
          >
            <h2 className="font-medium group-hover:text-primary">{p.name}</h2>
            {p.description && (
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>
            )}
            <p className="mt-auto pt-4 text-xs text-muted-foreground">
              {plural(p._count.tasks, 'task')}
            </p>
          </Link>
        ))}
      </div>
      {projects.data?.length === 0 && (
        <EmptyState icon={FolderKanban} title="No projects yet">
          Name your first project above to get a board for its tasks.
        </EmptyState>
      )}
      {projects.isError && (
        <p className="text-sm text-destructive">Could not load projects. Please try again.</p>
      )}
    </div>
  );
}
