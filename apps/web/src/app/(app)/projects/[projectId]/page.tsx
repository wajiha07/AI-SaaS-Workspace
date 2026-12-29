'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Badge, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { CALENDAR_QUERIES, projectApi, workspaceApi } from '@/lib/api';
import { useRealtime } from '@/hooks/use-realtime';
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Kanban,
  MessageSquare,
  Plus,
  Settings2,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { PRIORITY, TASK_STATUS, dueStampFromInput, isOverdue, shortDate } from '@/lib/format';
import { MentionText } from '@/components/mentions/mention-text';
import { MentionTextarea } from '@/components/mentions/mention-textarea';
import { PERMISSIONS, can } from '@/lib/permissions';
import { ProjectSettings } from '@/components/projects/project-settings';
import { TaskEditor } from '@/components/projects/task-editor';
import { Avatar } from '@/components/layout/page';

const COLUMNS = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELED'];

/** Shown only when they have tasks, to keep the board narrow. */
const OPTIONAL_COLUMNS = ['BACKLOG', 'CANCELED'];

const PRIORITIES = ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

const SELECT =
  'mt-1.5 h-9 w-full rounded-md border border-input bg-card px-2 text-sm font-normal text-foreground';

type ProjectData = Awaited<ReturnType<typeof projectApi.get>>;

type TaskChange = {
  taskId: string;
  status?: string;
  priority?: string;
  assigneeId?: string | null;
};

type ViewMode = 'board' | 'calendar';

export default function ProjectBoardPage() {
  const params = useParams<{ projectId: string }>();
  const linkedTask = useSearchParams().get('task');
  const workspace = useAuthStore((s) => s.workspace);
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [view, setView] = useState<ViewMode>('board');
  const [sprintName, setSprintName] = useState('');
  const [labelName, setLabelName] = useState('');
  const [labelColor, setLabelColor] = useState('#6366f1');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);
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

  // Notifications link to a task with ?task=.
  useEffect(() => {
    if (linkedTask) setSelectedTaskId(linkedTask);
  }, [linkedTask]);

  useEffect(() => {
    if (params.projectId) joinProject(params.projectId);
  }, [params.projectId, joinProject]);

  useEffect(() => {
    if (lastTaskEvent) {
      if (lastTaskEvent.type === 'comment:created') {
        void qc.invalidateQueries({ queryKey: ['comments', workspace?.id] });
      }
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

  const people = (members.data ?? []).map((m) => m.user);
  const memberNames = people.map((person) => person.name);

  const projectKey = ['project', workspace?.id, params.projectId];

  /** Shown at once, and put back if the server refuses. */
  const updateTask = useMutation({
    mutationFn: ({ taskId, ...data }: TaskChange) =>
      projectApi.updateTask(workspace!.id, taskId, data),
    onMutate: async ({ taskId, status, priority }) => {
      await qc.cancelQueries({ queryKey: projectKey });
      const previous = qc.getQueryData<ProjectData>(projectKey);
      qc.setQueryData<ProjectData>(projectKey, (current) =>
        current && {
          ...current,
          tasks: current.tasks.map((task) =>
            task.id === taskId
              ? { ...task, status: status ?? task.status, priority: priority ?? task.priority }
              : task,
          ),
        },
      );
      return { previous };
    },
    onError: (_error, _change, context) => qc.setQueryData(projectKey, context?.previous),
    onSettled: () => void refreshTasks(),
  });

  const removeTask = useMutation({
    mutationFn: (taskId: string) => projectApi.removeTask(workspace!.id, taskId),
    onSuccess: () => {
      setSelectedTaskId(null);
      refreshTasks();
    },
  });

  /** The board and both calendars show tasks. */
  function refreshTasks() {
    for (const key of CALENDAR_QUERIES) void qc.invalidateQueries({ queryKey: [key] });
    return qc.invalidateQueries({ queryKey: projectKey });
  }

  const createTask = useMutation({
    mutationFn: () =>
      projectApi.createTask(workspace!.id, params.projectId, {
        title,
        dueAt: dueAt ? dueStampFromInput(dueAt) : undefined,
      }),
    onSuccess: () => {
      setTitle('');
      setDueAt('');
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
      map[task.status] = [...(map[task.status] ?? []), task];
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

  const month = new Date();
  const leadingDays = new Date(month.getFullYear(), month.getMonth(), 1).getDay();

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
    <div className="relative flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/projects"
            aria-label="All projects"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <h1 className="truncate font-display text-lg font-semibold tracking-tight">
            {project.data?.name ?? 'Project'}
          </h1>
          <Badge tone={online ? 'success' : 'neutral'}>{online ? 'Live' : 'Offline'}</Badge>
          {project.data?.isArchived && <Badge tone="warning">Archived</Badge>}
          {project.data && can(workspace?.role, PERMISSIONS.PROJECT_UPDATE) && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8 shrink-0"
              aria-label="Edit project"
              aria-expanded={showSettings}
              onClick={() => setShowSettings(!showSettings)}
            >
              <Settings2 />
            </Button>
          )}
        </div>
        <form
          className="flex w-full gap-2 md:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) createTask.mutate();
          }}
        >
          <Input
            placeholder="Add a task"
            aria-label="Task title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-w-0 md:w-56"
          />
          <Input
            type="date"
            aria-label="Due date"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            className="w-36 shrink-0"
          />
          <Button type="submit" disabled={!title.trim() || createTask.isPending}>
            <Plus /> Add
          </Button>
        </form>
      </header>

      {showSettings && project.data && workspace && (
        <ProjectSettings
          workspaceId={workspace.id}
          project={project.data}
          canDelete={can(workspace.role, PERMISSIONS.PROJECT_DELETE)}
          onClose={() => setShowSettings(false)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 md:px-6">
        <div className="flex rounded-md bg-secondary p-0.5">
          {(['board', 'calendar'] as const).map((mode) => {
            const Icon = mode === 'board' ? Kanban : CalendarDays;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium capitalize transition-colors',
                  view === mode
                    ? 'bg-card text-foreground shadow-soft'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => setView(mode)}
              >
                <Icon className="size-3.5" /> {mode}
              </button>
            );
          })}
        </div>
        {(project.data?.sprints ?? []).map((s) => (
          <Badge key={s.id} tone={s.isActive ? 'primary' : 'neutral'} className="h-7">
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
            aria-label="New sprint name"
            value={sprintName}
            onChange={(e) => setSprintName(e.target.value)}
            className="h-7 w-28 text-xs"
          />
          <Button
            type="submit"
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label="Create sprint"
            disabled={!sprintName.trim() || createSprint.isPending}
          >
            <Plus />
          </Button>
        </form>
      </div>

      {(createTask.error ?? updateTask.error ?? project.error) && (
        <p className="px-4 pt-3 text-sm text-destructive md:px-6" role="alert">
          {(createTask.error ?? updateTask.error ?? project.error)?.message}
        </p>
      )}

      {view === 'board' && (
        <div className="flex min-h-0 flex-1 snap-x scroll-px-4 gap-3 overflow-x-auto px-4 py-4 md:snap-none md:px-6">
          {COLUMNS.filter((col) => !OPTIONAL_COLUMNS.includes(col) || byStatus[col]?.length).map((col) => (
            <section
              key={col}
              aria-label={TASK_STATUS[col]!.label}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(col);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const taskId = e.dataTransfer.getData('text/task-id');
                const task = project.data?.tasks.find((t) => t.id === taskId);
                if (task && task.status !== col) updateTask.mutate({ taskId, status: col });
              }}
              className={cn(
                'flex min-h-0 w-[80vw] max-w-xs shrink-0 snap-start flex-col rounded-xl bg-secondary/60 ring-inset transition-shadow md:w-auto md:min-w-60 md:max-w-none md:flex-1',
                dragOver === col && 'ring-2 ring-primary',
              )}
            >
              <h2 className="flex items-center gap-2 px-3 pb-2 pt-3 text-sm font-medium">
                <span className={cn('size-2 rounded-full', TASK_STATUS[col]!.dot)} />
                {TASK_STATUS[col]!.label}
                <span className="text-xs font-normal tabular-nums text-muted-foreground">
                  {byStatus[col]?.length ?? 0}
                </span>
              </h2>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2 pt-0">
                {project.isLoading && <Skeleton className="h-20 w-full" />}
                {(byStatus[col] ?? []).map((task) => {
                  const priority = PRIORITY[task.priority];
                  const overdue = isOverdue(task);
                  const comments = task._count?.comments ?? 0;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/task-id', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => setDragOver(null)}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={cn(
                        'block w-full cursor-grab rounded-lg border bg-card p-3 text-left shadow-soft transition-colors active:cursor-grabbing',
                        selectedTaskId === task.id
                          ? 'border-primary'
                          : 'border-border hover:border-primary/40',
                      )}
                    >
                      {(task.labels ?? []).length > 0 && (
                        <span className="mb-2 flex flex-wrap gap-x-2.5 gap-y-1">
                          {task.labels.map(({ label }) => (
                            <LabelDot key={label.id} label={label} />
                          ))}
                        </span>
                      )}
                      <span
                        className={cn(
                          'line-clamp-3 text-sm font-medium leading-snug',
                          task.status === 'DONE' && 'text-muted-foreground',
                        )}
                      >
                        {task.title}
                      </span>
                      {(priority || task.dueAt || comments > 0 || task.assignee) && (
                        <span className="mt-3 flex items-center gap-2.5 text-xs text-muted-foreground">
                          {priority && <Badge tone={priority.tone}>{priority.label}</Badge>}
                          {task.dueAt && (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                overdue && 'font-medium text-destructive',
                              )}
                            >
                              <CalendarDays className="size-3.5" />
                              {shortDate(task.dueAt)}
                              {overdue && <span className="sr-only">overdue</span>}
                            </span>
                          )}
                          {comments > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="size-3.5" />
                              {comments}
                            </span>
                          )}
                          {task.assignee && (
                            <Avatar
                              name={task.assignee.name}
                              className="ml-auto size-6 text-[10px]"
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
                {project.isSuccess && byStatus[col]?.length === 0 && (
                  <p className="px-1 py-6 text-center text-xs text-muted-foreground">
                    Drop a task here
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {view === 'calendar' && (
        <div className="flex-1 overflow-auto px-4 py-4 md:px-6">
          <h2 className="text-sm font-medium">
            {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </h2>
          <div className="mt-3 grid min-w-[640px] grid-cols-7 gap-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <p key={day} className="text-center text-xs text-muted-foreground">
                {day}
              </p>
            ))}
            {daysInMonth.map((day) => (
              <div
                key={day}
                style={day === 1 ? { gridColumnStart: leadingDays + 1 } : undefined}
                className={cn(
                  'min-h-24 rounded-lg border bg-card p-2',
                  day === month.getDate() ? 'border-primary' : 'border-border',
                )}
              >
                <p
                  className={cn(
                    'text-xs font-medium text-muted-foreground',
                    day === month.getDate() && 'text-primary',
                  )}
                >
                  {day}
                </p>
                <div className="mt-1 space-y-1">
                  {(tasksByDay[day] ?? []).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="block w-full truncate rounded bg-primary/10 px-1.5 py-1 text-left text-xs hover:bg-primary/20"
                      onClick={() => setSelectedTaskId(t.id)}
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedTask && (
        <aside
          aria-label="Task details"
          className="absolute inset-y-0 right-0 z-10 w-full max-w-md animate-in slide-in-from-right-8 overflow-y-auto border-l border-border bg-card p-5 shadow-glass duration-200"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSelectedTaskId(null);
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold leading-snug">{selectedTask.title}</h2>
            <Button
              size="icon"
              variant="ghost"
              className="-mr-2 -mt-1 shrink-0"
              aria-label="Close"
              autoFocus
              onClick={() => setSelectedTaskId(null)}
            >
              <X />
            </Button>
          </div>

          {workspace && (
            <TaskEditor
              key={selectedTask.id}
              workspaceId={workspace.id}
              task={selectedTask}
              canEdit={can(workspace.role, PERMISSIONS.TASK_UPDATE)}
              onSaved={refreshTasks}
            />
          )}

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs font-medium text-muted-foreground">
            <label>
              Status
              <select
                className={SELECT}
                value={selectedTask.status}
                onChange={(e) =>
                  updateTask.mutate({ taskId: selectedTask.id, status: e.target.value })
                }
              >
                {Object.entries(TASK_STATUS).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                className={SELECT}
                value={selectedTask.priority}
                onChange={(e) =>
                  updateTask.mutate({ taskId: selectedTask.id, priority: e.target.value })
                }
              >
                {PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY[value]?.label ?? 'None'}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2">
              Assignee
              <select
                className={SELECT}
                value={selectedTask.assignee?.id ?? ''}
                disabled={updateTask.isPending}
                onChange={(e) =>
                  updateTask.mutate({ taskId: selectedTask.id, assigneeId: e.target.value || null })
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
          </div>

          <section className="mt-6">
            <h3 className="text-sm font-medium">Labels</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(labels.data ?? []).map((label) => {
                const on = selectedTask.labels.some((entry) => entry.label.id === label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    aria-pressed={on}
                    disabled={toggleLabel.isPending}
                    onClick={() => toggleLabel.mutate(label.id)}
                    className={cn(
                      'rounded-md border px-2 py-1 transition-colors',
                      on
                        ? 'border-primary bg-primary/10'
                        : 'border-border text-muted-foreground hover:bg-accent',
                    )}
                  >
                    <LabelDot label={label} />
                  </button>
                );
              })}
              {labels.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">No labels yet</p>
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
                aria-label="New label name"
                className="h-8 text-xs"
              />
              <input
                type="color"
                aria-label="Label color"
                value={labelColor}
                onChange={(e) => setLabelColor(e.target.value)}
                className="size-8 shrink-0 cursor-pointer rounded border border-border bg-transparent"
              />
              <Button type="submit" size="sm" variant="outline" disabled={!labelName.trim()}>
                Add
              </Button>
            </form>
          </section>

          <section className="mt-6">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Time</h3>
              <div className="flex gap-1">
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
                  variant="ghost"
                  onClick={() => stopTimer.mutate()}
                  disabled={stopTimer.isPending}
                >
                  <Square className="size-3.5" /> Stop
                </Button>
              </div>
            </div>
            <div className="mt-2 space-y-1 text-sm text-muted-foreground">
              {(timeEntries.data ?? []).slice(0, 5).map((e) => (
                <p key={e.id} className="flex items-center gap-2">
                  <Clock className="size-3.5" />
                  {e.durationMin == null ? 'Running' : `${e.durationMin} min`}
                  <span className="text-xs">{new Date(e.startedAt).toLocaleString()}</span>
                </p>
              ))}
              {timeEntries.data?.length === 0 && <p>No time logged</p>}
            </div>
            {(startTimer.error ?? stopTimer.error) && (
              <p className="mt-1 text-xs text-destructive">
                {(startTimer.error ?? stopTimer.error)?.message}
              </p>
            )}
          </section>

          <section className="mt-6">
            <h3 className="text-sm font-medium">Comments</h3>
            <div className="mt-3 space-y-4">
              {(comments.data ?? []).map((c) => (
                <div key={c.id} className="flex gap-3">
                  <Avatar name={c.author.name} className="size-7" />
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{c.author.name}</p>
                    <p className="whitespace-pre-wrap break-words">
                      <MentionText text={c.body} names={memberNames} />
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <form
              className="mt-4 space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (comment.trim()) addComment.mutate();
              }}
            >
              <MentionTextarea
                value={comment}
                onValueChange={setComment}
                people={people.filter((person) => person.id !== user?.id)}
                placeholder="Add a comment. Type @ to mention someone"
                aria-label="Comment"
                className="min-h-[64px]"
              />
              <Button type="submit" size="sm" disabled={!comment.trim() || addComment.isPending}>
                Comment
              </Button>
              {addComment.error && (
                <p className="text-xs text-destructive">{addComment.error.message}</p>
              )}
            </form>
          </section>

          {can(workspace?.role, PERMISSIONS.TASK_DELETE) && (
            <div className="mt-8 border-t border-border pt-4">
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={removeTask.isPending}
                onClick={() => {
                  if (window.confirm(`Delete “${selectedTask.title}”?`)) removeTask.mutate(selectedTask.id);
                }}
              >
                <Trash2 /> Delete task
              </Button>
              {removeTask.error && (
                <p className="mt-1 text-sm text-destructive" role="alert">
                  {removeTask.error.message}
                </p>
              )}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

/** The user picks the colour, so it stays out of the text to keep the name readable. */
function LabelDot({ label }: { label: { name: string; color: string } }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
      {label.name}
    </span>
  );
}
