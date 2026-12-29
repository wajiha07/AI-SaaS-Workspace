import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { TaskPriority, TaskStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { PlanLimitsService } from '../../../common/plan/plan-limits.service';
import {
  NotificationsService,
  type NotifyInput,
} from '../../notifications/application/notifications.service';
import { MentionsService } from '../../notifications/application/mentions.service';
import { RealtimeGateway } from '../../../gateway/realtime.gateway';
import { ActivityLogService } from '../../audit/application/activity-log.service';
import type {
  CreateCommentDto,
  CreateLabelDto,
  CreateProjectDto,
  CreateSprintDto,
  CreateTaskDto,
  CreateTimeEntryDto,
  UpdateProjectDto,
  UpdateSprintDto,
  UpdateTaskDto,
} from '../presentation/dto/project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mentions: MentionsService,
    private readonly limits: PlanLimitsService,
    @Optional() private readonly realtime?: RealtimeGateway,
    @Optional() private readonly activity?: ActivityLogService,
  ) {}

  list(workspaceId: string) {
    return this.prisma.project.findMany({
      where: { workspaceId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { tasks: { where: { deletedAt: null } } } } },
    });
  }

  async get(workspaceId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId, deletedAt: null },
      include: {
        tasks: {
          where: { deletedAt: null, parentId: null },
          orderBy: [{ status: 'asc' }, { position: 'asc' }],
          include: {
            assignee: { select: { id: true, name: true, avatarUrl: true } },
            labels: { include: { label: true } },
            sprint: { select: { id: true, name: true } },
            _count: { select: { comments: true, timeEntries: true } },
          },
        },
        sprints: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async create(workspaceId: string, dto: CreateProjectDto) {
    await this.limits.assertCanCreateProject(workspaceId);
    return this.prisma.project.create({
      data: {
        workspaceId,
        name: dto.name,
        description: dto.description,
      },
    });
  }

  async update(workspaceId: string, projectId: string, dto: UpdateProjectDto) {
    await this.ensureProject(workspaceId, projectId);
    return this.prisma.project.update({
      where: { id: projectId },
      data: {
        name: dto.name,
        description: dto.description,
        isArchived: dto.isArchived,
      },
    });
  }

  async remove(workspaceId: string, projectId: string, actorId: string) {
    const project = await this.ensureProject(workspaceId, projectId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: { deletedAt: new Date() },
    });
    void this.activity?.record({
      workspaceId,
      actorId,
      projectId,
      verb: 'project.deleted',
      summary: `Deleted project “${project.name}”`,
    });
    return { success: true };
  }

  async listTasks(workspaceId: string, projectId: string) {
    await this.ensureProject(workspaceId, projectId);
    return this.prisma.task.findMany({
      where: { workspaceId, projectId, deletedAt: null },
      orderBy: [{ status: 'asc' }, { position: 'asc' }],
      include: {
        assignee: { select: { id: true, name: true, avatarUrl: true } },
        labels: { include: { label: true } },
        _count: { select: { comments: true } },
      },
    });
  }

  calendar(workspaceId: string, from: Date, to: Date, projectId?: string) {
    return this.prisma.task.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        project: { deletedAt: null, isArchived: false },
        dueAt: { gte: from, lte: to },
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { dueAt: 'asc' },
      include: {
        project: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });
  }

  unscheduled(workspaceId: string, projectId?: string) {
    return this.prisma.task.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        project: { deletedAt: null, isArchived: false },
        dueAt: null,
        status: { notIn: ['DONE', 'CANCELED'] },
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      include: {
        project: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });
  }

  async createTask(workspaceId: string, projectId: string, creatorId: string, dto: CreateTaskDto) {
    await this.ensureProject(workspaceId, projectId);
    if (dto.assigneeId) await this.ensureMember(workspaceId, dto.assigneeId);
    if (dto.sprintId) await this.ensureSprint(workspaceId, projectId, dto.sprintId);
    const maxPos = await this.prisma.task.aggregate({
      where: { projectId, deletedAt: null },
      _max: { position: true },
    });

    const task = await this.prisma.task.create({
      data: {
        workspaceId,
        projectId,
        creatorId,
        title: dto.title,
        description: dto.description,
        status: (dto.status as TaskStatus) ?? TaskStatus.TODO,
        priority: (dto.priority as TaskPriority) ?? TaskPriority.NONE,
        assigneeId: dto.assigneeId ?? null,
        sprintId: dto.sprintId ?? null,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        estimateMin: dto.estimateMin,
        position: (maxPos._max.position ?? 0) + 1,
      },
      include: {
        assignee: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    this.realtime?.emitToWorkspace(workspaceId, 'task:created', { projectId, task });
    this.realtime?.emitToProject(projectId, 'task:created', { projectId, task });
    void this.activity?.record({
      workspaceId,
      actorId: creatorId,
      projectId,
      taskId: task.id,
      verb: 'task.created',
      summary: `Created task “${task.title}”`,
    });
    void this.notifyAssigned(workspaceId, creatorId, task);
    return task;
  }

  async updateTask(workspaceId: string, taskId: string, actorId: string, dto: UpdateTaskDto) {
    const task = await this.ensureTask(workspaceId, taskId);
    if (dto.assigneeId) await this.ensureMember(workspaceId, dto.assigneeId);
    if (dto.sprintId) await this.ensureSprint(workspaceId, task.projectId, dto.sprintId);

    const dueAt = dto.dueAt === undefined ? undefined : dto.dueAt ? new Date(dto.dueAt) : null;
    const dueChanged = dueAt !== undefined && dueAt?.getTime() !== task.dueAt?.getTime();
    const assigneeChanged = dto.assigneeId !== undefined && dto.assigneeId !== task.assigneeId;

    const updated = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        title: dto.title,
        description: dto.description,
        status: dto.status as TaskStatus | undefined,
        priority: dto.priority as TaskPriority | undefined,
        assigneeId: dto.assigneeId === undefined ? undefined : dto.assigneeId,
        sprintId: dto.sprintId === undefined ? undefined : dto.sprintId,
        dueAt,
        // A new date or a new person needs a reminder of its own.
        dueReminderAt: dueChanged || assigneeChanged ? null : undefined,
        estimateMin: dto.estimateMin,
        position: dto.position,
        completedAt: dto.status === 'DONE' ? (task.completedAt ?? new Date()) : dto.status ? null : undefined,
      },
      include: {
        assignee: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    this.realtime?.emitToWorkspace(workspaceId, 'task:updated', {
      projectId: updated.projectId,
      task: updated,
    });
    this.realtime?.emitToProject(updated.projectId, 'task:updated', {
      projectId: updated.projectId,
      task: updated,
    });
    void this.activity?.record({
      workspaceId,
      actorId,
      projectId: updated.projectId,
      taskId: updated.id,
      verb: 'task.updated',
      summary: `Updated task “${updated.title}”`,
      metadata: { status: updated.status, priority: updated.priority } as Record<string, string>,
    });
    if (updated.assigneeId !== task.assigneeId) {
      void this.notifyAssigned(workspaceId, actorId, updated);
    }
    return updated;
  }

  async removeTask(workspaceId: string, taskId: string, actorId: string) {
    const task = await this.ensureTask(workspaceId, taskId);
    await this.prisma.task.update({
      where: { id: taskId },
      data: { deletedAt: new Date() },
    });
    this.realtime?.emitToWorkspace(workspaceId, 'task:deleted', {
      projectId: task.projectId,
      taskId,
    });
    this.realtime?.emitToProject(task.projectId, 'task:deleted', {
      projectId: task.projectId,
      taskId,
    });
    void this.activity?.record({
      workspaceId,
      actorId,
      projectId: task.projectId,
      taskId,
      verb: 'task.deleted',
      summary: `Deleted task “${task.title}”`,
    });
    return { success: true };
  }

  async addComment(workspaceId: string, taskId: string, authorId: string, dto: CreateCommentDto) {
    const task = await this.ensureTask(workspaceId, taskId);
    const comment = await this.prisma.taskComment.create({
      data: { taskId, authorId, body: dto.body },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });
    this.realtime?.emitToWorkspace(workspaceId, 'comment:created', {
      projectId: task.projectId,
      taskId,
      comment,
    });
    this.realtime?.emitToProject(task.projectId, 'comment:created', {
      projectId: task.projectId,
      taskId,
      comment,
    });
    void this.activity?.record({
      workspaceId,
      actorId: authorId,
      projectId: task.projectId,
      taskId,
      verb: 'comment.created',
      summary: `Commented on “${task.title}”`,
    });
    const href = `/projects/${task.projectId}?task=${taskId}`;
    const mentioned = await this.mentions.find(workspaceId, dto.body, authorId);
    void this.mentions.notify(workspaceId, mentioned, {
      title: `${comment.author.name} mentioned you on “${task.title}”`,
      body: comment.body,
      href,
    });
    // Same person can be both creator and assignee.
    const watchers = new Set([task.creatorId, task.assigneeId]);
    for (const userId of watchers) {
      if (!userId || userId === authorId || mentioned.includes(userId)) continue;
      void this.notifyMember(workspaceId, {
        userId,
        type: 'COMMENT',
        title: `${comment.author.name} commented on “${task.title}”`,
        body: comment.body.slice(0, 200),
        href,
      });
    }
    return comment;
  }

  async listComments(workspaceId: string, taskId: string) {
    await this.ensureTask(workspaceId, taskId);
    return this.prisma.taskComment.findMany({
      where: { taskId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
      },
    });
  }

  // ─── Sprints ───────────────────────────────────────────────────────────────

  async listSprints(workspaceId: string, projectId: string) {
    await this.ensureProject(workspaceId, projectId);
    return this.prisma.sprint.findMany({
      where: { workspaceId, projectId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { tasks: true } } },
    });
  }

  async createSprint(workspaceId: string, projectId: string, dto: CreateSprintDto) {
    await this.ensureProject(workspaceId, projectId);
    return this.prisma.sprint.create({
      data: {
        workspaceId,
        projectId,
        name: dto.name,
        goal: dto.goal,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        isActive: dto.isActive ?? false,
      },
    });
  }

  async updateSprint(
    workspaceId: string,
    projectId: string,
    sprintId: string,
    dto: UpdateSprintDto,
  ) {
    await this.ensureSprint(workspaceId, projectId, sprintId);
    if (dto.isActive) {
      await this.prisma.sprint.updateMany({
        where: { projectId, isActive: true },
        data: { isActive: false },
      });
    }
    return this.prisma.sprint.update({
      where: { id: sprintId },
      data: {
        name: dto.name,
        goal: dto.goal,
        startDate: dto.startDate === undefined ? undefined : dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate === undefined ? undefined : dto.endDate ? new Date(dto.endDate) : null,
        isActive: dto.isActive,
      },
    });
  }

  async removeSprint(workspaceId: string, projectId: string, sprintId: string) {
    await this.ensureSprint(workspaceId, projectId, sprintId);
    await this.prisma.task.updateMany({
      where: { sprintId },
      data: { sprintId: null },
    });
    await this.prisma.sprint.delete({ where: { id: sprintId } });
    return { success: true };
  }

  // ─── Labels ────────────────────────────────────────────────────────────────

  listLabels(workspaceId: string, projectId?: string) {
    return this.prisma.label.findMany({
      where: {
        workspaceId,
        OR: projectId ? [{ projectId }, { projectId: null }] : undefined,
      },
      orderBy: { name: 'asc' },
    });
  }

  async createLabel(workspaceId: string, dto: CreateLabelDto) {
    try {
      return await this.prisma.label.create({
        data: {
          workspaceId,
          projectId: dto.projectId ?? null,
          name: dto.name.trim(),
          color: dto.color ?? '#64748b',
        },
      });
    } catch {
      throw new ConflictException('Label already exists');
    }
  }

  async setTaskLabels(workspaceId: string, taskId: string, labelIds: string[]) {
    const task = await this.ensureTask(workspaceId, taskId);

    const wanted = [...new Set(labelIds)];
    const usable = await this.prisma.label.count({
      where: {
        id: { in: wanted },
        workspaceId,
        OR: [{ projectId: task.projectId }, { projectId: null }],
      },
    });
    if (usable !== wanted.length) throw new NotFoundException('Label not found');

    await this.prisma.$transaction([
      this.prisma.taskLabel.deleteMany({ where: { taskId } }),
      this.prisma.taskLabel.createMany({
        data: wanted.map((labelId) => ({ taskId, labelId })),
        skipDuplicates: true,
      }),
    ]);

    return this.prisma.task.findUnique({
      where: { id: taskId },
      include: { labels: { include: { label: true } } },
    });
  }

  // ─── Time tracking ─────────────────────────────────────────────────────────

  async listTimeEntries(workspaceId: string, taskId: string) {
    await this.ensureTask(workspaceId, taskId);
    return this.prisma.timeEntry.findMany({
      where: { taskId },
      orderBy: { startedAt: 'desc' },
      include: { user: { select: { id: true, name: true } } },
    });
  }

  async startTimer(workspaceId: string, taskId: string, userId: string, note?: string) {
    await this.ensureTask(workspaceId, taskId);

    const open = await this.prisma.timeEntry.findFirst({
      where: { taskId, userId, endedAt: null },
    });
    if (open) return open;

    return this.prisma.timeEntry.create({
      data: {
        taskId,
        userId,
        startedAt: new Date(),
        note,
      },
    });
  }

  async stopTimer(workspaceId: string, taskId: string, userId: string) {
    const open = await this.prisma.timeEntry.findFirst({
      where: { taskId, userId, endedAt: null, task: { workspaceId } },
    });
    if (!open) throw new NotFoundException('No running timer');

    const endedAt = new Date();
    const durationMin = Math.max(
      1,
      Math.round((endedAt.getTime() - open.startedAt.getTime()) / 60_000),
    );
    return this.prisma.timeEntry.update({
      where: { id: open.id },
      data: { endedAt, durationMin },
    });
  }

  async addTimeEntry(
    workspaceId: string,
    taskId: string,
    userId: string,
    dto: CreateTimeEntryDto,
  ) {
    await this.ensureTask(workspaceId, taskId);

    const startedAt = new Date(dto.startedAt);
    const endedAt = dto.endedAt ? new Date(dto.endedAt) : null;
    const durationMin =
      dto.durationMin ??
      (endedAt
        ? Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / 60_000))
        : null);

    return this.prisma.timeEntry.create({
      data: {
        taskId,
        userId,
        startedAt,
        endedAt,
        durationMin,
        note: dto.note,
      },
    });
  }

  private async notifyAssigned(
    workspaceId: string,
    actorId: string,
    task: { id: string; title: string; projectId: string; assigneeId: string | null },
  ) {
    if (!task.assigneeId || task.assigneeId === actorId) return;
    await this.notifyMember(workspaceId, {
      userId: task.assigneeId,
      type: 'TASK',
      title: `You were assigned “${task.title}”`,
      href: `/projects/${task.projectId}?task=${task.id}`,
      email: true,
    });
  }

  /** Skips people who have since left the workspace. */
  private async notifyMember(workspaceId: string, input: Omit<NotifyInput, 'workspaceId'>) {
    const member = await this.prisma.workspaceMember
      .findUnique({ where: { workspaceId_userId: { workspaceId, userId: input.userId } } })
      .catch(() => null);
    if (member) await this.notifications.notify({ ...input, workspaceId });
  }

  private async ensureTask(workspaceId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, workspaceId, deletedAt: null, project: { deletedAt: null } },
    });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private async ensureMember(workspaceId: string, userId: string) {
    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!member) throw new BadRequestException('Assignee is not a workspace member');
  }

  private async ensureProject(workspaceId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, workspaceId, deletedAt: null },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  private async ensureSprint(workspaceId: string, projectId: string, sprintId: string) {
    const sprint = await this.prisma.sprint.findFirst({
      where: { id: sprintId, workspaceId, projectId },
    });
    if (!sprint) throw new NotFoundException('Sprint not found');
    return sprint;
  }
}
