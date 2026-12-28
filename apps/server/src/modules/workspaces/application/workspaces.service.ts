import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PlanTier, Prisma, WorkspaceRole } from '@prisma/client';
import { slugify } from '@ai-workspace/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { generateToken, hashToken } from '../../../common/utils/crypto.util';
import type {
  CreateWorkspaceDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  UpdateWorkspaceDto,
} from '../presentation/dto/workspace.dto';

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string) {
    const memberships = await this.prisma.workspaceMember.findMany({
      where: { userId, workspace: { deletedAt: null } },
      include: {
        workspace: {
          include: { subscription: true },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      logoUrl: m.workspace.logoUrl,
      plan: m.workspace.subscription?.plan ?? PlanTier.FREE,
      role: m.role,
    }));
  }

  async create(userId: string, dto: CreateWorkspaceDto) {
    const baseSlug = dto.slug || slugify(dto.name) || 'workspace';
    let slug = baseSlug;
    let i = 1;
    while (await this.prisma.workspace.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${i++}`;
    }

    const workspace = await this.prisma.workspace.create({
      data: {
        name: dto.name,
        slug,
        ownerId: userId,
        members: {
          create: { userId, role: WorkspaceRole.OWNER },
        },
        subscription: {
          create: { plan: PlanTier.FREE, status: 'ACTIVE', seats: 1 },
        },
      },
      include: { subscription: true },
    });

    return {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      logoUrl: workspace.logoUrl,
      plan: workspace.subscription?.plan ?? PlanTier.FREE,
      role: WorkspaceRole.OWNER,
    };
  }

  async get(workspaceId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: {
        subscription: true,
        _count: { select: { members: true, projects: true, documents: true } },
      },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return workspace;
  }

  async update(workspaceId: string, dto: UpdateWorkspaceDto) {
    return this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        name: dto.name,
        description: dto.description,
        logoUrl: dto.logoUrl,
      },
    });
  }

  async getAiProfile(workspaceId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      select: { settings: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return readAiProfile(workspace.settings);
  }

  async updateAiProfile(
    workspaceId: string,
    dto: { instructions?: string; defaultModel?: string },
  ) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      select: { settings: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    const current =
      workspace.settings && typeof workspace.settings === 'object' && !Array.isArray(workspace.settings)
        ? (workspace.settings as Record<string, unknown>)
        : {};
    const previous =
      current.ai && typeof current.ai === 'object' && !Array.isArray(current.ai)
        ? (current.ai as Record<string, unknown>)
        : {};
    const settings = {
      ...current,
      ai: {
        ...previous,
        ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
        ...(dto.defaultModel !== undefined ? { defaultModel: dto.defaultModel } : {}),
      },
    } as Prisma.InputJsonValue;

    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { settings },
    });
    return readAiProfile(settings);
  }

  async remove(workspaceId: string, userId: string) {
    const ws = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
    });
    if (!ws) throw new NotFoundException('Workspace not found');
    if (ws.ownerId !== userId) {
      throw new ForbiddenException('Only the owner can delete the workspace');
    }
    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { deletedAt: new Date() },
    });
    return { success: true };
  }

  async listMembers(workspaceId: string) {
    return this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: { id: true, email: true, name: true, avatarUrl: true },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async invite(workspaceId: string, invitedById: string, dto: InviteMemberDto) {
    const email = dto.email.toLowerCase();
    const existingMember = await this.prisma.workspaceMember.findFirst({
      where: { workspaceId, user: { email } },
    });
    if (existingMember) throw new ConflictException('User is already a member');

    const token = generateToken();
    const invite = await this.prisma.workspaceInvite.create({
      data: {
        workspaceId,
        email,
        role: dto.role as WorkspaceRole,
        tokenHash: hashToken(token),
        invitedById,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      status: invite.status,
      expiresAt: invite.expiresAt,
      ...(process.env.NODE_ENV === 'production' ? {} : { inviteToken: token }),
    };
  }

  listInvites(workspaceId: string) {
    return this.prisma.workspaceInvite.findMany({
      where: { workspaceId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });
  }

  async acceptInvite(userId: string, userEmail: string, token: string) {
    const invite = await this.prisma.workspaceInvite.findFirst({
      where: {
        tokenHash: hashToken(token),
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      include: { workspace: true },
    });
    if (!invite) throw new NotFoundException('Invite not found or expired');
    if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new ForbiddenException('Invite email does not match your account');
    }

    await this.prisma.$transaction([
      this.prisma.workspaceMember.upsert({
        where: {
          workspaceId_userId: { workspaceId: invite.workspaceId, userId },
        },
        create: {
          workspaceId: invite.workspaceId,
          userId,
          role: invite.role,
        },
        update: { role: invite.role },
      }),
      this.prisma.workspaceInvite.update({
        where: { id: invite.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      }),
    ]);

    return {
      workspaceId: invite.workspaceId,
      workspaceName: invite.workspace.name,
      role: invite.role,
    };
  }

  async updateMemberRole(
    workspaceId: string,
    memberUserId: string,
    dto: UpdateMemberRoleDto,
    actorId: string,
  ) {
    if (memberUserId === actorId && dto.role !== 'OWNER') {
      // prevent accidental self-demotion without transfer flow
    }

    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: memberUserId } },
    });
    if (!member) throw new NotFoundException('Member not found');

    if (member.role === 'OWNER' && dto.role !== 'OWNER') {
      const owners = await this.prisma.workspaceMember.count({
        where: { workspaceId, role: 'OWNER' },
      });
      if (owners <= 1) {
        throw new ForbiddenException('Cannot demote the last owner');
      }
    }

    return this.prisma.workspaceMember.update({
      where: { workspaceId_userId: { workspaceId, userId: memberUserId } },
      data: { role: dto.role as WorkspaceRole },
    });
  }

  async removeMember(workspaceId: string, memberUserId: string) {
    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: memberUserId } },
    });
    if (!member) throw new NotFoundException('Member not found');
    if (member.role === 'OWNER') {
      throw new ForbiddenException('Cannot remove an owner; transfer ownership first');
    }
    await this.prisma.workspaceMember.delete({
      where: { workspaceId_userId: { workspaceId, userId: memberUserId } },
    });
    return { success: true };
  }
}

function readAiProfile(settings: unknown) {
  const empty = { instructions: '', defaultModel: 'gpt-4o' };
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return empty;
  const ai = (settings as { ai?: { instructions?: unknown; defaultModel?: unknown } }).ai;
  return {
    instructions: typeof ai?.instructions === 'string' ? ai.instructions : '',
    defaultModel: typeof ai?.defaultModel === 'string' ? ai.defaultModel : 'gpt-4o',
  };
}
