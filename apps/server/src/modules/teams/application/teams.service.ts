import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ActivityLogService } from '../../audit/application/activity-log.service';

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
  ) {}

  list(workspaceId: string) {
    return this.prisma.team.findMany({
      where: { workspaceId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { members: true, projects: true } },
      },
    });
  }

  async get(workspaceId: string, teamId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, workspaceId },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
        },
        projects: { where: { deletedAt: null }, select: { id: true, name: true } },
      },
    });
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }

  async create(
    workspaceId: string,
    actorId: string,
    dto: { name: string; description?: string },
  ) {
    try {
      const team = await this.prisma.team.create({
        data: {
          workspaceId,
          name: dto.name.trim(),
          description: dto.description,
          members: { create: { userId: actorId, role: 'LEAD' } },
        },
      });
      await this.activity.record({
        workspaceId,
        actorId,
        verb: 'team.created',
        summary: `Created team “${team.name}”`,
      });
      return team;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Team name already exists');
      }
      throw err;
    }
  }

  async update(
    workspaceId: string,
    teamId: string,
    dto: { name?: string; description?: string },
  ) {
    await this.ensure(workspaceId, teamId);
    return this.prisma.team.update({
      where: { id: teamId },
      data: {
        name: dto.name?.trim(),
        description: dto.description,
      },
    });
  }

  async remove(workspaceId: string, teamId: string) {
    await this.ensure(workspaceId, teamId);
    await this.prisma.project.updateMany({
      where: { teamId },
      data: { teamId: null },
    });
    await this.prisma.team.delete({ where: { id: teamId } });
    return { success: true };
  }

  async addMember(workspaceId: string, teamId: string, userId: string, role = 'MEMBER') {
    await this.ensure(workspaceId, teamId);
    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!member) throw new NotFoundException('User is not a workspace member');

    try {
      return await this.prisma.teamMember.create({
        data: { teamId, userId, role },
        include: { user: { select: { id: true, name: true, email: true } } },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('User already on team');
      }
      throw err;
    }
  }

  async removeMember(workspaceId: string, teamId: string, userId: string) {
    await this.ensure(workspaceId, teamId);
    await this.prisma.teamMember.deleteMany({ where: { teamId, userId } });
    return { success: true };
  }

  private async ensure(workspaceId: string, teamId: string) {
    const team = await this.prisma.team.findFirst({ where: { id: teamId, workspaceId } });
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }
}
