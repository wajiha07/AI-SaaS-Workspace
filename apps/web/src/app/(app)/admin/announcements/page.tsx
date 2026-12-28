'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Input, Textarea, Skeleton } from '@ai-workspace/ui';
import { adminApi } from '@/lib/api';

export default function AdminAnnouncementsPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const list = useQuery({
    queryKey: ['admin-announcements'],
    queryFn: () => adminApi.announcements(),
  });

  const create = useMutation({
    mutationFn: () => adminApi.createAnnouncement({ title, body }),
    onSuccess: () => {
      setTitle('');
      setBody('');
      void qc.invalidateQueries({ queryKey: ['admin-announcements'] });
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.updateAnnouncement(id, { isActive }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-announcements'] }),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-border/70 bg-card/70 p-5 shadow-soft">
        <h2 className="text-sm font-medium">New announcement</h2>
        <div className="mt-4 space-y-3">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
          />
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Body"
            className="min-h-[120px]"
          />
          <Button
            disabled={!title.trim() || !body.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            Publish
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        {list.isLoading && <Skeleton className="h-24 w-full" />}
        {(list.data ?? []).map((a) => (
          <div
            key={a.id}
            className="rounded-xl border border-border/70 bg-card/70 p-4 shadow-soft"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium">{a.title}</p>
                  <Badge>{a.isActive ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{a.body}</p>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  {a.audience} · {new Date(a.createdAt).toLocaleString()}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggle.mutate({ id: a.id, isActive: !a.isActive })}
              >
                {a.isActive ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          </div>
        ))}
        {!list.isLoading && (list.data?.length ?? 0) === 0 && (
          <p className="text-sm text-muted-foreground">No announcements yet.</p>
        )}
      </section>
    </div>
  );
}
