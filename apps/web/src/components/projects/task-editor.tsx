'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Input, Textarea } from '@ai-workspace/ui';
import { projectApi } from '@/lib/api';
import { dateInputValue, dueStampFromInput } from '@/lib/format';

type EditableTask = {
  id: string;
  title: string;
  description: string | null;
  dueAt: string | null;
};

/** Title, description, and due date. Give it `key={task.id}` so a draft never moves between tasks. */
export function TaskEditor({
  workspaceId,
  task,
  canEdit,
  onSaved,
}: {
  workspaceId: string;
  task: EditableTask;
  canEdit: boolean;
  onSaved: () => Promise<unknown>;
}) {
  // Only what the person changed, so saving does not undo someone else's edit.
  const [draft, setDraft] = useState<{ title?: string; description?: string; due?: string }>({});
  const saved = {
    title: task.title,
    description: task.description ?? '',
    due: task.dueAt ? dateInputValue(task.dueAt) : '',
  };
  const value = { ...saved, ...draft };
  const changed = {
    title: value.title.trim() !== saved.title,
    description: value.description !== saved.description,
    due: value.due !== saved.due,
  };
  const dirty = changed.title || changed.description || changed.due;

  const save = useMutation({
    mutationFn: async () => {
      await projectApi.updateTask(workspaceId, task.id, {
        ...(changed.title ? { title: value.title.trim() } : {}),
        ...(changed.description ? { description: value.description } : {}),
        ...(changed.due ? { dueAt: value.due ? dueStampFromInput(value.due) : null } : {}),
      });
      await onSaved();
    },
    onSuccess: () => setDraft({}),
  });

  const label = 'block text-xs font-medium text-muted-foreground';

  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty && value.title.trim()) save.mutate();
      }}
    >
      <label className={label}>
        Title
        <Input
          className="mt-1.5 text-foreground"
          value={value.title}
          maxLength={300}
          disabled={!canEdit}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </label>
      <label className={label}>
        Description
        <Textarea
          className="mt-1.5 min-h-24 font-normal text-foreground"
          value={value.description}
          maxLength={10000}
          disabled={!canEdit}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </label>
      <label className={label}>
        Due date
        <Input
          type="date"
          className="mt-1.5 text-foreground"
          value={value.due}
          disabled={!canEdit}
          onChange={(e) => setDraft({ ...draft, due: e.target.value })}
        />
      </label>
      {dirty && (
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={!value.title.trim() || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setDraft({})}>
            Discard
          </Button>
        </div>
      )}
      {save.error && (
        <p className="text-sm text-destructive" role="alert">
          {save.error.message}
        </p>
      )}
    </form>
  );
}
