'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Badge, Skeleton, Textarea, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { projectApi, workspaceApi } from '@/lib/api';
import { useRealtime } from '@/hooks/use-realtime';
import { CalendarDays, Kanban, Timer } from 'lucide-react';

const COLUMNS = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const;

type ViewMode = 'board' | 'calendar';

export default function ProjectBoardPage() {
  const params = useParams<{ projectId: string }>();
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [view, setView] = useState<ViewMode>('board');
  const [sprintName, setSprintName] = useState('');
  const [labelName, setLabelName] = useState('');
  const [labelColor, setLabelColor] = useState('#6366f1');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const { online, lastTaskEvent, joinProject } = useRealtime(workspace?.id);

  const project = useQuery({
    queryKey: ['project', workspace?.id, params.projectId],
    queryFn: () => projectApi.get(workspace!.id, params.projectId),
    enabled: Boolean(workspace?.id && params.projectId),
  });

  const labels = useQuery({
    queryKey: ['labels', workspace?.id, params.projectId],
    queryFn: () => projectApi.listLabels(workspace!.id, params.projectId),
    enabled: Boolean(workspace?.id && params.projectId),
  });

  useEffect(() => {
    if (params.projectId) joinProject(params.projectId);
  }, [params.projectId, joinProject]);

  useEffect(() => {
    if (lastTaskEvent) {
      void qc.invalidateQueries({ queryKey: ['project', workspace?.id, params.projectId] });
    }
  }, [lastTaskEvent, qc, workspace?.id, params.projectId]);

  const monthRange = useMemo(() => {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    return { from: from.toISOString(), to: to.toISOString() };
  }, []);

  const calendar = useQuery({
    queryKey: ['calendar', workspace?.id, params.projectId, monthRange.from],
    queryFn: () =>
      projectApi.calendar(workspace!.id, monthRange.from, monthRange.to, params.projectId),
    enabled: Boolean(workspace?.id && view === 'calendar'),
  });

  const comments = useQuery({
    queryKey: ['comments', workspace?.id, selectedTaskId],
    queryFn: () => projectApi.listComments(workspace!.id, selectedTaskId!),
    enabled: Boolean(workspace?.id && selectedTaskId),
  });

  const timeEntries = useQuery({
    queryKey: ['time', workspace?.id, selectedTaskId],
    queryFn: () => projectApi.listTimeEntries(workspace!.id, selectedTaskId!),
    enabled: Boolean(workspace?.id && selectedTaskId),
  });

  const members = useQuery({
    queryKey: ['members', workspace?.id],
    queryFn: () => workspaceApi.members(workspace!.id),
    enabled: Boolean(workspace?.id && selectedTaskId),
  });

  const assign = useMutation({
    mutationFn: ({ taskId, assigneeId }: { taskId: string; assigneeId: string | null }) =>
      projectApi.updateTask(workspace!.id, taskId, { assigneeId }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['project', workspace?.id, params.projectId] });
    },
  });

  const createTask = useMutation({
    mutationFn: () =>
      projectApi.createTask(workspace!.id, params.projectId, {
        title,
        dueAt: dueAt || undefined,
      }),
    onSuccess: () => {
      setTitle('');
      setDueAt('');
      void qc.invalidateQueries({ queryKey: ['project', workspace?.id, params.projectId] });
    },
  });

  const moveTask = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: string }) =>
      projectApi.updateTask(workspace!.id, taskId, { status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['project', workspace?.id, params.projectId] });
    },
  });

  const createSprint = useMutation({
    mutationFn: () => projectApi.createSprint(workspace!.id, params.projectId, sprintName),
    onSuccess: () => {
      setSprintName('');
      void qc.invalidateQueries({ queryKey: ['project', workspace?.id, params.projectId] });
    },
  });

  const addComment = useMutation({
    mutationFn: () => projectApi.addComment(workspace!.id, selectedTaskId!, comment),
    onSuccess: () => {
      setComment('');
      void qc.invalidateQueries({ queryKey: ['comments', workspace?.id, selectedTaskId] });
    },
  });

  const startTimer = useMutation({
    mutationFn: () => projectApi.startTimer(workspace!.id, selectedTaskId!),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['time', workspace?.id, selectedTaskId] }),
  });

  const stopTimer = useMutation({
    mutationFn: () => projectApi.stopTimer(workspace!.id, selectedTaskId!),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['time', workspace?.id, selectedTaskId] }),
  });

  const createLabel = useMutation({
    mutationFn: () =>
      projectApi.createLabel(workspace!.id, {
        name: labelName.trim(),
        color: labelColor,
        projectId: params.projectId,
      }),
    onSuccess: () => {
      setLabelName('');
      void qc.invalidateQueries({ queryKey: ['labels', workspace?.id, params.projectId] });
    },
  });

  const byStatus = useMemo(() => {
    const map: Record<string, NonNullable<typeof project.data>['tasks']> = {};
    for (const col of COLUMNS) map[col] = [];
    for (const task of project.data?.tasks ?? []) {
      const key = COLUMNS.includes(task.status as (typeof COLUMNS)[number])
        ? task.status
        : 'TODO';
      map[key] = [...(map[key] ?? []), task];
    }
    return map;
  }, [project.data?.tasks]);

  const selectedTask = project.data?.tasks.find((t) => t.id === selectedTaskId);

  const toggleLabel = useMutation({
    mutationFn: (labelId: string) => {
      const current = selectedTask?.labels.map((entry) => entry.label.id) ?? [];
      const next = current.includes(labelId)
        ? current.filter((id) => id !== labelId)
        : [...current, labelId];
      return projectApi.setTaskLabels(workspace!.id, selectedTaskId!, next);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['project', workspace?.id, params.projectId] });
    },
  });

  const daysInMonth = useMemo(() => {
    const d = new Date();
    const count = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => i + 1);
  }, []);

  const tasksByDay = useMemo(() => {
    const map: Record<number, typeof calendar.data> = {};
    for (const t of calendar.data ?? []) {
      if (!t.dueAt) continue;
      const day = new Date(t.dueAt).getDate();
      map[day] = [...(map[day] ?? []), t];
    }
    return map;
  }, [calendar.data]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link href="/projects" className="text-sm text-muted-foreground hover:text-foreground">
            ← Projects
          </Link>
          <h1 className="font-display text-xl font-semibold tracking-tight">
            {project.data?.name ?? 'Project'}
          </h1>
          <span
            className={cn('size-2 rounded-full', online ? 'bg-emerald-500' : 'bg-muted-foreground/40')}
            title="Realtime"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-border p-0.5">
            <button
              type="button"
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs',
                view === 'board' && 'bg-foreground text-background',
              )}
              onClick={() => setView('board')}
            >
              <Kanban className="size-3.5" /> Board
            </button>
            <button
              type="button"
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs',
                view === 'calendar' && 'bg-foreground text-background',
              )}
              onClick={() => setView('calendar')}
            >
              <CalendarDays className="size-3.5" /> Calendar
            </button>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) createTask.mutate();
            }}
          >
            <Input
              placeholder="Add task"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-40"
            />
            <Input
              type="date"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="w-36"
            />
            <Button type="submit" disabled={!title.trim() || createTask.isPending}>
              Add
            </Button>
          </form>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex-1 overflow-auto p-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {(project.data?.sprints ?? []).map((s) => (
              <Badge key={s.id} className={cn(s.isActive && 'bg-foreground text-background')}>
                {s.name}
                {s.isActive ? ' · active' : ''}
              </Badge>
            ))}
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (sprintName.trim()) createSprint.mutate();
              }}
            >
              <Input
                placeholder="New sprint"
                value={sprintName}
                onChange={(e) => setSprintName(e.target.value)}
                className="h-8 w-32 text-xs"
              />
              <Button type="submit" size="sm" variant="outline">
                Sprint
              </Button>
            </form>
          </div>

          {view === 'board' && (
            <div className="flex gap-4 overflow-x-auto">
              {project.isLoading &&
                COLUMNS.map((c) => <Skeleton key={c} className="h-64 min-w-[240px] flex-1" />)}
              {COLUMNS.map((col) => (
                <div
                  key={col}
                  className="flex min-w-[240px] flex-1 flex-col rounded-xl border border-border/70 bg-card/50 p-3 backdrop-blur"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {col.replace('_', ' ')}
                    </p>
                    <Badge>{byStatus[col]?.length ?? 0}</Badge>
                  </div>
                  <div className="space-y-2">
                    {(byStatus[col] ?? []).map((task) => (
                      <div
                        key={task.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedTaskId(task.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedTaskId(task.id);
                          }
                        }}
                        className={cn(
                          'w-full cursor-pointer rounded-lg border border-border/60 bg-background/80 p-3 text-left shadow-soft',
                          selectedTaskId === task.id && 'border-foreground/40',
                        )}
                      >
                        <p className="text-sm font-medium">{task.title}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {task.dueAt && (
                            <span className="text-[10px] text-muted-foreground">
                              {new Date(task.dueAt).toLocaleDateString()}
                            </span>
                          )}
                          {(task._count?.comments ?? 0) > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              {task._count.comments} comments
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(task.labels ?? []).map(({ label }) => (
                            <span
                              key={label.id}
                              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                              style={{ backgroundColor: label.color }}
                            >
                              {label.name}
                            </span>
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {COLUMNS.filter((c) => c !== task.status).map((next) => (
                            <button
                              key={next}
                              type="button"
                              className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveTask.mutate({ taskId: task.id, status: next });
                              }}
                            >
                              → {next.replace('_', ' ')}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {view === 'calendar' && (
            <div className="grid grid-cols-7 gap-2">
              {daysInMonth.map((day) => (
                <div
                  key={day}
                  className="min-h-24 rounded-lg border border-border/60 bg-card/40 p-2"
                >
                  <p className="text-xs font-medium text-muted-foreground">{day}</p>
                  <div className="mt-1 space-y-1">
                    {(tasksByDay[day] ?? []).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className="block w-full truncate rounded bg-foreground/5 px-1 py-0.5 text-left text-[10px]"
                        onClick={() => setSelectedTaskId(t.id)}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {selectedTask && (
          <aside className="w-full max-w-sm shrink-0 overflow-y-auto border-l border-border/80 p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-medium">{selectedTask.title}</h2>
              <Button size="sm" variant="ghost" onClick={() => setSelectedTaskId(null)}>
                Close
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{selectedTask.status}</p>

            <label className="mt-4 block text-xs font-medium uppercase text-muted-foreground">
              Assignee
              <select
                className="mt-2 h-9 w-full rounded-md border border-border bg-background px-2 text-sm font-normal normal-case text-foreground"
                value={selectedTask.assignee?.id ?? ''}
                disabled={assign.isPending}
                onChange={(e) =>
                  assign.mutate({ taskId: selectedTask.id, assigneeId: e.target.value || null })
                }
              >
                <option value="">Unassigned</option>
                {(members.data ?? []).map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </label>
            {assign.error && <p className="mt-1 text-xs text-destructive">{assign.error.message}</p>}

            <div className="mt-4">
              <p className="text-xs font-medium uppercase text-muted-foreground">Labels</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(labels.data ?? []).map((label) => {
                  const on = selectedTask.labels.some((entry) => entry.label.id === label.id);
                  return (
                    <button
                      key={label.id}
                      type="button"
                      disabled={toggleLabel.isPending}
                      onClick={() => toggleLabel.mutate(label.id)}
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-medium text-white',
                        on ? 'ring-2 ring-foreground ring-offset-1' : 'opacity-70',
                      )}
                      style={{ backgroundColor: label.color }}
                    >
                      {label.name}
                    </button>
                  );
                })}
                {(labels.data?.length ?? 0) === 0 && (
                  <p className="text-xs text-muted-foreground">No labels yet</p>
                )}
              </div>
              <form
                className="mt-2 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (labelName.trim()) createLabel.mutate();
                }}
              >
                <Input
                  value={labelName}
                  onChange={(e) => setLabelName(e.target.value)}
                  placeholder="New label"
                  className="h-8 text-xs"
                />
                <input
                  type="color"
                  aria-label="Label color"
                  value={labelColor}
                  onChange={(e) => setLabelColor(e.target.value)}
                  className="h-8 w-8 shrink-0 cursor-pointer rounded border border-border bg-transparent"
                />
                <Button type="submit" size="sm" variant="outline" disabled={!labelName.trim()}>
                  Add
                </Button>
              </form>
            </div>

            <div className="mt-4 flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => startTimer.mutate()}
                disabled={startTimer.isPending}
              >
                <Timer className="size-3.5" /> Start
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => stopTimer.mutate()}
                disabled={stopTimer.isPending}
              >
                Stop
              </Button>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">Time</p>
              {(timeEntries.data ?? []).slice(0, 5).map((e) => (
                <p key={e.id} className="text-xs text-muted-foreground">
                  {e.durationMin ?? '…'} min · {new Date(e.startedAt).toLocaleString()}
                </p>
              ))}
              {(timeEntries.data?.length ?? 0) === 0 && (
                <p className="text-xs text-muted-foreground">No time logged</p>
              )}
            </div>

            <div className="mt-6 space-y-2">
              <p className="text-xs font-medium uppercase text-muted-foreground">Comments</p>
              {(comments.data ?? []).map((c) => (
                <div key={c.id} className="rounded-md border border-border/60 p-2 text-sm">
                  <p className="text-xs text-muted-foreground">{c.author.name}</p>
                  <p className="mt-0.5">{c.body}</p>
                </div>
              ))}
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (comment.trim()) addComment.mutate();
                }}
              >
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a comment…"
                  className="min-h-[64px]"
                />
                <Button type="submit" size="sm" disabled={!comment.trim()}>
                  Comment
                </Button>
              </form>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
