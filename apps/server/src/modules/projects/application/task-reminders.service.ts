import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/application/notifications.service';

const HOUR = 60 * 60 * 1000;
const CHECK_EVERY = 5 * 60 * 1000;
const REMIND_BEFORE = 24 * HOUR;
/** Someone who has just set a due date does not need reminding of it. */
const SETTLE_TIME = HOUR;
const BATCH = 100;

/** Reminds people of tasks that are due within a day. */
@Injectable()
export class TaskRemindersService implements OnModuleDestroy {
  private readonly logger = new Logger(TaskRemindersService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Called by the API process only: it holds the connections for live notifications. */
  start() {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), CHECK_EVERY);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.sendDue();
    } catch (err) {
      this.logger.error(`Reminders failed: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /** Returns how many tasks it reminded someone of. */
  async sendDue(now = new Date()): Promise<number> {
    let sent = 0;
    for (;;) {
      const tasks = await this.prisma.task.findMany({
        where: {
          deletedAt: null,
          dueReminderAt: null,
          status: { notIn: ['DONE', 'CANCELED'] },
          dueAt: { gt: now, lte: new Date(now.getTime() + REMIND_BEFORE) },
          updatedAt: { lte: new Date(now.getTime() - SETTLE_TIME) },
          project: { deletedAt: null, isArchived: false },
          workspace: { deletedAt: null },
        },
        orderBy: { dueAt: 'asc' },
        take: BATCH,
        include: { project: { select: { name: true } } },
      });
      for (const task of tasks) {
        if (await this.remind(task, now)) sent += 1;
      }
      if (tasks.length < BATCH) return sent;
    }
  }

  private async remind(
    task: {
      id: string;
      title: string;
      dueAt: Date | null;
      updatedAt: Date;
      workspaceId: string;
      projectId: string;
      assigneeId: string | null;
      creatorId: string;
      project: { name: string };
    },
    now: Date,
  ): Promise<boolean> {
    // Several API instances may see the same task: only one of them gets to mark it.
    const claimed = await this.prisma.task.updateMany({
      where: { id: task.id, dueReminderAt: null, dueAt: task.dueAt },
      data: { dueReminderAt: now, updatedAt: task.updatedAt },
    });
    if (claimed.count === 0) return false;

    const userId = task.assigneeId ?? task.creatorId;
    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: task.workspaceId, userId } },
      select: { user: { select: { timezone: true } } },
    });
    if (!member) return false;

    await this.notifications.notify({
      userId,
      workspaceId: task.workspaceId,
      type: 'TASK',
      title: `“${task.title}” is due soon`,
      body: `Due ${formatDay(task.dueAt!, member.user.timezone)} in ${task.project.name}`,
      href: `/projects/${task.projectId}?task=${task.id}`,
      email: true,
    });
    return true;
  }
}

function formatDay(date: Date, timeZone: string): string {
  const options = { weekday: 'long', day: 'numeric', month: 'long' } as const;
  try {
    return date.toLocaleDateString('en-GB', { ...options, timeZone });
  } catch {
    return date.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
  }
}
