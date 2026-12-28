'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button, Textarea, Skeleton } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { workspaceApi } from '@/lib/api';

const MODELS = [
  { id: 'gpt-4o', label: 'GPT-4o — best quality' },
  { id: 'gpt-4o-mini', label: 'GPT-4o mini — faster, cheaper' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini — latest small model' },
];

export default function AiMemoryPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [instructions, setInstructions] = useState('');
  const [defaultModel, setDefaultModel] = useState('gpt-4o');

  const profile = useQuery({
    queryKey: ['ai-profile', workspace?.id],
    queryFn: () => workspaceApi.aiProfile(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  useEffect(() => {
    if (!profile.data) return;
    setInstructions(profile.data.instructions);
    setDefaultModel(profile.data.defaultModel || 'gpt-4o');
  }, [profile.data]);

  const save = useMutation({
    mutationFn: () =>
      workspaceApi.updateAiProfile(workspace!.id, { instructions, defaultModel }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ai-profile', workspace?.id] }),
  });

  return (
    <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur">
      <h2 className="text-lg font-semibold">Workspace AI memory</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Instructions every chat in this workspace follows — tone, product facts, and what the team should never invent.
      </p>

      {profile.isLoading ? (
        <Skeleton className="mt-6 h-40 w-full" />
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <label className="block text-sm font-medium">
            Default model
            <select
              className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
            >
              {MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Memory
            <Textarea
              className="mt-1 min-h-[180px]"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Example: We sell AI Workspace Pro to product teams. Prefer short bullets. Never promise features that are not shipped."
            />
          </label>
          <Button type="submit" disabled={save.isPending || !workspace}>
            {save.isPending ? 'Saving…' : 'Save memory'}
          </Button>
          {save.isSuccess && <p className="text-sm text-emerald-600">Saved. New chats will use this.</p>}
        </form>
      )}
    </div>
  );
}
