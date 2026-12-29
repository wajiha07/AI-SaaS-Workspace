'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { Button, Input, Textarea } from '@ai-workspace/ui';
import { CALENDAR_QUERIES, projectApi } from '@/lib/api';

export function ProjectSettings({
  workspaceId,
  project,
  canDelete,
  onClose,
}: {
  workspaceId: string;
  project: { id: string; name: string; description: string | null; isArchived: boolean };
  canDelete: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');

  const refreshLists = () =>
    Promise.all(
      ['projects', 'dashboard', ...CALENDAR_QUERIES].map((key) =>
        qc.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['project', workspaceId, project.id] }),
      refreshLists(),
    ]);

  const save = useMutation({
    mutationFn: () =>
      projectApi.update(workspaceId, project.id, { name: name.trim(), description: description.trim() }),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });

  const archive = useMutation({
    mutationFn: () => projectApi.update(workspaceId, project.id, { isArchived: !project.isArchived }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: () => projectApi.remove(workspaceId, project.id),
    onSuccess: () => {
      void refreshLists();
      router.replace('/projects');
    },
  });

  const busy = save.isPending || archive.isPending || remove.isPending;
  const error = save.error ?? archive.error ?? remove.error;

  return (
    <form
      aria-label="Project settings"
      className="border-b border-border bg-card px-4 py-4 md:px-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) save.mutate();
      }}
    >
      <div className="max-w-xl space-y-3">
        <label className="block text-xs font-medium text-muted-foreground">
          Project name
          <Input
            className="mt-1.5 text-foreground"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="block text-xs font-medium text-muted-foreground">
          Description
          <Textarea
            className="mt-1.5 font-normal text-foreground"
            value={description}
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={busy || !name.trim()}>
            Save
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto"
            disabled={busy}
            onClick={() => archive.mutate()}
          >
            {project.isArchived ? <ArchiveRestore /> : <Archive />}
            {project.isArchived ? 'Restore' : 'Archive'}
          </Button>
          {canDelete && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Delete “${project.name}” and all its tasks?`)) remove.mutate();
              }}
            >
              <Trash2 /> Delete project
            </Button>
          )}
        </div>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error.message}
          </p>
        )}
      </div>
    </form>
  );
}
