import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class ActivityLogService {
  constructor(private readonly prisma: PrismaService) {}

  record(input: {
    workspaceId: string;
    actorId?: string | null;
    verb: string;
    summary: string;
    projectId?: string | null;
    taskId?: string | null;
    metadata?: Prisma.InputJsonValue;
  }) {
    return this.prisma.activityLog.create({
      data: {
        workspaceId: input.workspaceId,
        actorId: input.actorId ?? null,
        verb: input.verb,
        summary: input.summary,
        projectId: input.projectId ?? null,
        taskId: input.taskId ?? null,
        metadata: input.metadata ?? {},
      },
    });
  }

  list(workspaceId: string, take = 50) {
    return this.prisma.activityLog.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take,
      include: {
        actor: { select: { id: true, name: true, avatarUrl: true } },
        project: { select: { id: true, name: true } },
        task: { select: { id: true, title: true } },
      },
    });
  }
}
