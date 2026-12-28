'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Button, Input, Skeleton, cn } from '@ai-workspace/ui';
import { useAuthStore } from '@/stores/auth-store';
import { projectApi, type CalendarTask } from '@/lib/api';

type View = 'month' | 'week' | 'agenda';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STATUSES = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELED'] as const;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function dueStamp(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).toISOString();
}

function dateInputValue(iso: string) {
  const date = new Date(iso);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function rangeEnd(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export default function CalendarPage() {
  const workspace = useAuthStore((s) => s.workspace);
  const qc = useQueryClient();
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [view, setView] = useState<View>('month');
  const [projectId, setProjectId] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDay, setDraftDay] = useState<Date | null>(null);

  const today = startOfDay(new Date());

  const visible = useMemo(() => {
    if (view === 'week') {
      const start = addDays(cursor, -cursor.getDay());
      const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
      return { start, end: days[6]!, days, label: `${days[0]!.toLocaleDateString()} – ${days[6]!.toLocaleDateString()}` };
    }
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const gridStart = addDays(monthStart, -monthStart.getDay());
    const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    return {
      start: days[0]!,
      end: days[41]!,
      days,
      label: cursor.toLocaleString(undefined, { month: 'long', year: 'numeric' }),
    };
  }, [cursor, view]);

  const projects = useQuery({
    queryKey: ['projects', workspace?.id],
    queryFn: () => projectApi.list(workspace!.id),
    enabled: Boolean(workspace?.id),
  });

  const tasks = useQuery({
    queryKey: ['calendar', workspace?.id, visible.start.toISOString(), visible.end.toISOString(), projectId],
    queryFn: () =>
      projectApi.calendar(
        workspace!.id,
        visible.start.toISOString(),
        rangeEnd(visible.end).toISOString(),
        projectId || undefined,
      ),
    enabled: Boolean(workspace?.id),
  });

  const overdue = useQuery({
    queryKey: ['calendar-overdue', workspace?.id, projectId, today.toISOString()],
    queryFn: () =>
      projectApi.calendar(
        workspace!.id,
        addDays(today, -180).toISOString(),
        rangeEnd(addDays(today, -1)).toISOString(),
        projectId || undefined,
      ),
    enabled: Boolean(workspace?.id),
  });

  const unscheduled = useQuery({
    queryKey: ['calendar-unscheduled', workspace?.id, projectId],
    queryFn: () => projectApi.unscheduled(workspace!.id, projectId || undefined),
    enabled: Boolean(workspace?.id),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['calendar'] });
    void qc.invalidateQueries({ queryKey: ['calendar-overdue'] });
    void qc.invalidateQueries({ queryKey: ['calendar-unscheduled'] });
  };

  const move = useMutation({
    mutationFn: ({ taskId, day }: { taskId: string; day: Date }) =>
      projectApi.updateTask(workspace!.id, taskId, { dueAt: dueStamp(day) }),
    onSuccess: refresh,
  });

  const update = useMutation({
    mutationFn: (data: { taskId: string; status?: string; dueAt?: string | null }) =>
      projectApi.updateTask(workspace!.id, data.taskId, {
        ...(data.status ? { status: data.status } : {}),
        ...(data.dueAt !== undefined ? { dueAt: data.dueAt } : {}),
      }),
    onSuccess: refresh,
  });

  const create = useMutation({
    mutationFn: () =>
      projectApi.createTask(workspace!.id, projectId, {
        title: draftTitle.trim(),
        dueAt: draftDay ? dueStamp(draftDay) : undefined,
      }),
    onSuccess: () => {
      setDraftTitle('');
      refresh();
    },
  });

  const visibleTasks = (tasks.data ?? []).filter((task) => !hideDone || task.status !== 'DONE');
  const overdueTasks = (overdue.data ?? []).filter(
    (task) => task.status !== 'DONE' && task.status !== 'CANCELED',
  );
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarTask[]>();
    for (const task of visibleTasks) {
      if (!task.dueAt) continue;
      const key = startOfDay(new Date(task.dueAt)).toISOString();
      map.set(key, [...(map.get(key) ?? []), task]);
    }
    return map;
  }, [visibleTasks]);

  const selected =
    visibleTasks.find((task) => task.id === selectedId) ??
    overdueTasks.find((task) => task.id === selectedId) ??
    (unscheduled.data ?? []).find((task) => task.id === selectedId) ??
    null;

  function shift(direction: -1 | 1) {
    setCursor((current) =>
      view === 'week'
        ? addDays(current, direction * 7)
        : new Date(current.getFullYear(), current.getMonth() + direction, 1),
    );
  }

  function onDropDay(day: Date, event: React.DragEvent) {
    event.preventDefault();
    const taskId = event.dataTransfer.getData('text/task-id');
    if (taskId) move.mutate({ taskId, day });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <div className="min-w-0 flex-1 overflow-y-auto p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight">Calendar</h1>
            <p className="text-sm text-muted-foreground">
              {overdueTasks.length} overdue · {(unscheduled.data ?? []).length} unscheduled ·{' '}
              {visibleTasks.length} in view
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => shift(-1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCursor(today)}>
              Today
            </Button>
            <Button variant="outline" size="sm" onClick={() => shift(1)}>
              Next
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="mr-2 text-sm font-medium">{visible.label}</p>
          {(['month', 'week', 'agenda'] as const).map((item) => (
            <Button
              key={item}
              size="sm"
              variant={view === item ? 'default' : 'outline'}
              onClick={() => setView(item)}
            >
              {item[0]!.toUpperCase() + item.slice(1)}
            </Button>
          ))}
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">All projects</option>
            {(projects.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(e) => setHideDone(e.target.checked)}
            />
            Hide done
          </label>
        </div>

        {overdueTasks.length > 0 && (
          <div className="mt-4 rounded-xl border border-warning/30 bg-warning/10 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-warning">
              Overdue
            </p>
            <div className="mt-2 grid auto-cols-[10rem] grid-flow-col gap-2 overflow-x-auto pb-1">
              {overdueTasks.slice(0, 8).map((task) => (
                <TaskChip key={task.id} task={task} overdue onSelect={setSelectedId} />
              ))}
            </div>
          </div>
        )}

        {(unscheduled.data ?? []).length > 0 && (
          <div className="mt-3 rounded-xl border border-border p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Unscheduled: drag onto a day
            </p>
            <div className="mt-2 grid auto-cols-[10rem] grid-flow-col gap-2 overflow-x-auto pb-1">
              {(unscheduled.data ?? []).map((task) => (
                <TaskChip key={task.id} task={task} onSelect={setSelectedId} />
              ))}
            </div>
          </div>
        )}

        {tasks.isLoading ? (
          <div className="mt-4 grid grid-cols-7 gap-2">
            {Array.from({ length: view === 'week' ? 7 : 35 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        ) : view === 'agenda' ? (
          <Agenda days={visible.days} byDay={byDay} onSelect={setSelectedId} />
        ) : (
          <>
            <div className="mt-4 grid grid-cols-7 gap-2 text-center text-xs text-muted-foreground">
              {WEEKDAYS.map((day) => (
                <div key={day}>{day}</div>
              ))}
            </div>
            <div className={cn('mt-2 grid grid-cols-7 gap-2', view === 'week' && 'min-h-[420px]')}>
              {visible.days.map((day) => {
                const items = byDay.get(startOfDay(day).toISOString()) ?? [];
                const inMonth = day.getMonth() === cursor.getMonth();
                return (
                  <div
                    key={day.toISOString()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => onDropDay(day, e)}
                    onClick={() => setDraftDay(day)}
                    className={cn(
                      'min-h-28 rounded-lg border p-2',
                      sameDay(day, today) ? 'border-primary' : 'border-border',
                      inMonth || view === 'week' ? 'bg-card' : 'bg-transparent opacity-60',
                      draftDay && sameDay(draftDay, day) && 'ring-1 ring-primary',
                    )}
                  >
                    <p className={cn('text-xs font-medium', sameDay(day, today) && 'text-primary')}>
                      {day.getDate()}
                    </p>
                    <div className="mt-1 space-y-1">
                      {items.slice(0, view === 'week' ? 8 : 3).map((task) => (
                        <TaskChip key={task.id} task={task} onSelect={setSelectedId} />
                      ))}
                      {items.length > (view === 'week' ? 8 : 3) && (
                        <p className="text-[10px] text-muted-foreground">+{items.length - (view === 'week' ? 8 : 3)}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <aside className="w-full shrink-0 overflow-y-auto border-t border-border p-4 lg:w-80 lg:border-l lg:border-t-0">
        <h2 className="text-sm font-medium">
          {draftDay
            ? draftDay.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
            : 'Schedule'}
        </h2>
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draftTitle.trim() && projectId) create.mutate();
          }}
        >
          <Input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder={projectId ? 'New task title' : 'Choose a project to add a task'}
            disabled={!projectId}
          />
          <Button type="submit" size="sm" disabled={!projectId || !draftTitle.trim() || create.isPending}>
            Add on this day
          </Button>
        </form>

        {selected && (
          <div className="mt-6 space-y-3 border-t border-border pt-4">
            <p className="font-medium">{selected.title}</p>
            <p className="text-xs text-muted-foreground">
              {selected.project.name}
              {selected.assignee ? ` · ${selected.assignee.name}` : ''}
              {selected.priority !== 'NONE' ? ` · ${selected.priority}` : ''}
            </p>
            <label className="block text-xs text-muted-foreground">
              Status
              <select
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                value={selected.status}
                onChange={(e) => update.mutate({ taskId: selected.id, status: e.target.value })}
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-muted-foreground">
              Due
              <Input
                type="date"
                className="mt-1"
                value={selected.dueAt ? dateInputValue(selected.dueAt) : ''}
                onChange={(e) => {
                  const value = e.target.value;
                  update.mutate({
                    taskId: selected.id,
                    dueAt: value
                      ? dueStamp(new Date(`${value}T12:00:00`))
                      : null,
                  });
                }}
              />
            </label>
            <Link href={`/projects/${selected.project.id}`} className="inline-block text-xs underline-offset-2 hover:underline">
              Open project
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

function TaskChip({
  task,
  overdue = false,
  onSelect,
}: {
  task: CalendarTask;
  overdue?: boolean;
  onSelect: (id: string) => void;
}) {
  const late =
    overdue ||
    (task.dueAt != null &&
      startOfDay(new Date(task.dueAt)) < startOfDay(new Date()) &&
      task.status !== 'DONE' &&
      task.status !== 'CANCELED');
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/task-id', task.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(task.id);
      }}
      title={`${task.title} · ${task.project.name}`}
      className={cn(
        'block w-full min-w-20 truncate rounded px-1.5 py-1 text-left text-xs',
        task.status === 'DONE' && 'text-muted-foreground line-through',
        late ? 'bg-warning/15 text-warning' : 'bg-primary/10 hover:bg-primary/20',
        task.priority === 'URGENT' && 'ring-1 ring-destructive',
      )}
    >
      {task.title}
    </button>
  );
}

function Agenda({
  days,
  byDay,
  onSelect,
}: {
  days: Date[];
  byDay: Map<string, CalendarTask[]>;
  onSelect: (id: string) => void;
}) {
  const filled = days.filter((day) => (byDay.get(startOfDay(day).toISOString()) ?? []).length > 0);
  if (filled.length === 0) {
    return <p className="mt-6 text-sm text-muted-foreground">Nothing due in this range.</p>;
  }
  return (
    <div className="mt-4 space-y-4">
      {filled.map((day) => (
        <section key={day.toISOString()}>
          <h2 className="text-sm font-medium">
            {day.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
          </h2>
          <div className="mt-2 space-y-1">
            {(byDay.get(startOfDay(day).toISOString()) ?? []).map((task) => (
              <TaskChip key={task.id} task={task} onSelect={onSelect} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
