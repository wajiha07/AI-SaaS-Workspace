import type { BadgeTone } from '@ai-workspace/ui';

export const TASK_STATUS: Record<string, { label: string; dot: string; color: string }> = {
  BACKLOG: { label: 'Backlog', dot: 'bg-muted-foreground/50', color: 'hsl(var(--muted-foreground))' },
  TODO: { label: 'To do', dot: 'bg-muted-foreground', color: 'hsl(var(--muted-foreground))' },
  IN_PROGRESS: { label: 'In progress', dot: 'bg-info', color: 'hsl(var(--info))' },
  IN_REVIEW: { label: 'In review', dot: 'bg-warning', color: 'hsl(var(--warning))' },
  DONE: { label: 'Done', dot: 'bg-success', color: 'hsl(var(--success))' },
  CANCELED: { label: 'Canceled', dot: 'bg-destructive', color: 'hsl(var(--destructive))' },
};

export const PRIORITY: Record<string, { label: string; tone: BadgeTone }> = {
  LOW: { label: 'Low', tone: 'neutral' },
  MEDIUM: { label: 'Medium', tone: 'info' },
  HIGH: { label: 'High', tone: 'warning' },
  URGENT: { label: 'Urgent', tone: 'danger' },
};

export function documentStatus(status: string | undefined): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'READY':
      return { label: 'Ready', tone: 'success' };
    case 'PROCESSING':
      return { label: 'Indexing', tone: 'info' };
    case 'FAILED':
      return { label: 'Failed', tone: 'danger' };
    default:
      return { label: 'Stored', tone: 'neutral' };
  }
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function relativeTime(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d ago` : shortDate(iso);
}

/** Past its due day and still open. */
export function isOverdue(task: { dueAt: string | null; status: string }): boolean {
  if (!task.dueAt || task.status === 'DONE' || task.status === 'CANCELED') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(task.dueAt) < today;
}

/** Due dates are stored as noon local time, so they stay on the same day in nearby time zones. */
export function dueStamp(date: Date): string {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).toISOString();
}

export function dueStampFromInput(value: string): string {
  return dueStamp(new Date(`${value}T12:00:00`));
}

export function dateInputValue(iso: string): string {
  const date = new Date(iso);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
