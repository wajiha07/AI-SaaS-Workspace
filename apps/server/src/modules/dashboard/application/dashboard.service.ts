import { Injectable, NotFoundException } from '@nestjs/common';
import { PLAN_LIMITS } from '@ai-workspace/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { effectivePlan } from '../../../common/plan/effective-plan.util';
import { tokensUsedThisPeriod } from '../../../common/utils/usage-period.util';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: { subscription: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const plan = effectivePlan(workspace);
    const limits = PLAN_LIMITS[plan];
    const tokenLimit = Number.isFinite(limits.aiTokensPerMonth)
      ? limits.aiTokensPerMonth
      : null;
    const storageLimitBytes = Number.isFinite(limits.storageMb)
      ? limits.storageMb * 1024 * 1024
      : null;

    const liveTasks = {
      workspaceId,
      deletedAt: null,
      project: { deletedAt: null, isArchived: false },
    };

    const since14d = daysAgo(14);
    const since7d = daysAgo(7);

    const [
      projectCount,
      taskCount,
      openTaskCount,
      chatCount,
      documentCount,
      memberCount,
      tasksByStatusRaw,
      recentProjects,
      recentChats,
      recentDocuments,
      myTasks,
      activity,
      usageRecords,
      chatsThisWeek,
      docsThisWeek,
      tasksCompletedWeek,
      unreadNotifications,
    ] = await Promise.all([
      this.prisma.project.count({
        where: { workspaceId, deletedAt: null, isArchived: false },
      }),
      this.prisma.task.count({ where: liveTasks }),
      this.prisma.task.count({
        where: {
          ...liveTasks,
          status: { notIn: ['DONE', 'CANCELED'] },
        },
      }),
      this.prisma.chat.count({
        where: { workspaceId, ownerId: userId, deletedAt: null },
      }),
      this.prisma.document.count({
        where: { workspaceId, deletedAt: null },
      }),
      this.prisma.workspaceMember.count({ where: { workspaceId } }),
      this.prisma.task.groupBy({
        by: ['status'],
        where: liveTasks,
        _count: { _all: true },
      }),
      this.prisma.project.findMany({
        where: { workspaceId, deletedAt: null, isArchived: false },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          updatedAt: true,
          _count: { select: { tasks: { where: { deletedAt: null } } } },
        },
      }),
      this.prisma.chat.findMany({
        where: { workspaceId, ownerId: userId, deletedAt: null },
        orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
        take: 5,
        select: {
          id: true,
          title: true,
          lastMessageAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.document.findMany({
        where: { workspaceId, deletedAt: null },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          title: true,
          fileName: true,
          status: true,
          updatedAt: true,
        },
      }),
      this.prisma.task.findMany({
        where: {
          ...liveTasks,
          assigneeId: userId,
          status: { notIn: ['DONE', 'CANCELED'] },
        },
        orderBy: [{ dueAt: 'asc' }, { updatedAt: 'desc' }],
        take: 8,
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          dueAt: true,
          project: { select: { id: true, name: true } },
        },
      }),
      this.prisma.activityLog.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        take: 12,
        include: {
          actor: { select: { id: true, name: true, avatarUrl: true } },
        },
      }),
      this.prisma.usageRecord.findMany({
        where: {
          workspaceId,
          metric: 'AI_TOKENS',
          createdAt: { gte: since14d },
        },
        orderBy: { createdAt: 'asc' },
        select: { quantity: true, createdAt: true },
      }),
      this.prisma.chat.count({
        where: {
          workspaceId,
          ownerId: userId,
          deletedAt: null,
          createdAt: { gte: since7d },
        },
      }),
      this.prisma.document.count({
        where: { workspaceId, deletedAt: null, createdAt: { gte: since7d } },
      }),
      this.prisma.task.count({
        where: {
          ...liveTasks,
          status: 'DONE',
          completedAt: { gte: since7d },
        },
      }),
      this.prisma.notification.count({
        where: {
          userId,
          readAt: null,
          OR: [{ workspaceId }, { workspaceId: null }],
        },
      }),
    ]);

    const tasksByStatus: Record<string, number> = {
      BACKLOG: 0,
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      DONE: 0,
      CANCELED: 0,
    };
    for (const row of tasksByStatusRaw) {
      tasksByStatus[row.status] = row._count._all;
    }

    const aiTokensUsed = Number(tokensUsedThisPeriod(workspace));
    const storageUsed = Number(workspace.storageUsedBytes);

    return {
      workspace: {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        plan,
      },
      counts: {
        projects: projectCount,
        tasks: taskCount,
        openTasks: openTaskCount,
        chats: chatCount,
        documents: documentCount,
        members: memberCount,
      },
      week: {
        chatsCreated: chatsThisWeek,
        documentsAdded: docsThisWeek,
        tasksCompleted: tasksCompletedWeek,
      },
      tasksByStatus,
      usage: {
        plan,
        aiTokensUsedMonth: aiTokensUsed,
        aiTokensLimit: tokenLimit,
        storageUsedBytes: storageUsed,
        storageLimitBytes,
        usagePeriodStart: workspace.usagePeriodStart,
      },
      aiUsageSeries: buildDailySeries(usageRecords, 14),
      recentProjects,
      recentChats,
      recentDocuments,
      myTasks,
      activity: activity.map((a) => ({
        id: a.id,
        verb: a.verb,
        summary: a.summary,
        createdAt: a.createdAt,
        projectId: a.projectId,
        taskId: a.taskId,
        actor: a.actor,
      })),
      unreadNotifications,
    };
  }
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function buildDailySeries(
  records: Array<{ quantity: bigint; createdAt: Date }>,
  days: number,
): Array<{ date: string; tokens: number }> {
  const map = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    map.set(d.toISOString().slice(0, 10), 0);
  }
  for (const r of records) {
    const key = r.createdAt.toISOString().slice(0, 10);
    if (map.has(key)) {
      map.set(key, (map.get(key) ?? 0) + Number(r.quantity));
    }
  }
  return [...map.entries()].map(([date, tokens]) => ({ date, tokens }));
}
