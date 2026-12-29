import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlanTier, Prisma, WorkspaceRole } from '@prisma/client';
import { slugify } from '@ai-workspace/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { effectivePlan } from '../../../common/plan/effective-plan.util';
import { PlanLimitsService } from '../../../common/plan/plan-limits.service';
import { EmailService } from '../../auth/infrastructure/email.service';
import { NotificationsService } from '../../notifications/application/notifications.service';
import { RealtimeGateway } from '../../../gateway/realtime.gateway';
import { generateToken, hashToken } from '../../../common/utils/crypto.util';
import type {
  CreateWorkspaceDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  UpdateWorkspaceDto,
} from '../presentation/dto/workspace.dto';

@Injectable()
export class WorkspacesService {
  private readonly logger = new Logger(WorkspacesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly limits: PlanLimitsService,
    @Optional() private readonly realtime?: RealtimeGateway,
  ) {}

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
      plan: effectivePlan(m.workspace),
      role: m.role,
    }));
  }

  async create(userId: string, dto: CreateWorkspaceDto) {
    await this.limits.assertCanCreateWorkspace(userId);

    const baseSlug = dto.slug || slugify(dto.name) || 'workspace';
    const taken = await this.prisma.workspace.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });
    // A random suffix cannot collide with a request running at the same time.
    const slug = taken ? `${baseSlug}-${generateToken(4)}` : baseSlug;
    const workspace = await this.insertWorkspace(userId, dto.name, slug).catch((err: unknown) => {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return this.insertWorkspace(userId, dto.name, `${baseSlug}-${generateToken(4)}`);
      }
      throw err;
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

  private insertWorkspace(userId: string, name: string, slug: string) {
    return this.prisma.workspace.create({
      data: {
        name,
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
    return serializeWorkspace(workspace);
  }

  async update(workspaceId: string, dto: UpdateWorkspaceDto) {
    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        name: dto.name,
        description: dto.description,
        logoUrl: dto.logoUrl,
      },
    });
    return serializeWorkspace(workspace);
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
    await this.limits.assertCanAddMember(workspaceId);

    // A new invite replaces older ones, so only the latest link works.
    await this.prisma.workspaceInvite.updateMany({
      where: { workspaceId, email, status: 'PENDING' },
      data: { status: 'REVOKED' },
    });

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
      include: {
        workspace: { select: { name: true } },
        invitedBy: { select: { name: true } },
      },
    });

    const path = `/invite?token=${token}`;
    const link = `${this.config.get<string>('appUrl')}${path}`;
    const emailSent = await this.sendInviteEmail(email, {
      link,
      workspaceName: invite.workspace.name,
      inviterName: invite.invitedBy.name,
    });

    const invitee = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true },
    });
    if (invitee) {
      await this.notifications.notify({
        userId: invitee.id,
        type: 'INVITE',
        title: `${invite.invitedBy.name} invited you to ${invite.workspace.name}`,
        body: `You were invited as ${invite.role.toLowerCase()}. Open to accept.`,
        href: path,
      });
    }

    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      status: invite.status,
      expiresAt: invite.expiresAt,
      emailSent,
      // Without a delivered email the inviter has to share the link themselves.
      ...(emailSent ? {} : { inviteUrl: link }),
    };
  }

  private async sendInviteEmail(
    to: string,
    input: { link: string; workspaceName: string; inviterName: string },
  ): Promise<boolean> {
    if (!this.email.configured) return false;
    try {
      await this.email.send({ to, ...this.email.inviteEmail(input) });
      return true;
    } catch (err) {
      this.logger.error(`Invite email failed: ${String(err)}`);
      return false;
    }
  }

  listInvites(workspaceId: string) {
    return this.prisma.workspaceInvite.findMany({
      where: { workspaceId, status: 'PENDING', expiresAt: { gt: new Date() } },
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
        workspace: { deletedAt: null },
      },
      include: { workspace: true },
    });
    if (!invite) throw new NotFoundException('Invite not found or expired');
    if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new ForbiddenException('Invite email does not match your account');
    }

    const alreadyMember = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId } },
    });
    if (!alreadyMember) await this.limits.assertCanAddMember(invite.workspaceId);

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
        update: {}, // never change an existing member's role
      }),
      this.prisma.workspaceInvite.update({
        where: { id: invite.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      }),
    ]);

    await this.notifications.notify({
      userId: invite.invitedById,
      workspaceId: invite.workspaceId,
      type: 'INVITE',
      title: `${userEmail} joined ${invite.workspace.name}`,
      href: '/settings/workspace',
    });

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
    actorRole: WorkspaceRole,
  ) {
    const member = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: memberUserId } },
    });
    if (!member) throw new NotFoundException('Member not found');

    if (actorRole !== 'OWNER' && (member.role === 'OWNER' || dto.role === 'OWNER')) {
      throw new ForbiddenException('Only an owner can grant or change the owner role');
    }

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
    await this.prisma.$transaction([
      this.prisma.workspaceMember.delete({
        where: { workspaceId_userId: { workspaceId, userId: memberUserId } },
      }),
      // Someone who has left cannot finish them.
      this.prisma.task.updateMany({
        where: {
          workspaceId,
          assigneeId: memberUserId,
          status: { notIn: ['DONE', 'CANCELED'] },
        },
        data: { assigneeId: null },
      }),
    ]);
    await this.realtime?.removeFromWorkspace(workspaceId, memberUserId);
    return { success: true };
  }
}

/** BigInt columns cannot be JSON-serialized. */
function serializeWorkspace<T extends { storageUsedBytes: bigint; aiTokensUsedMonth: bigint }>(
  workspace: T,
) {
  return {
    ...workspace,
    storageUsedBytes: workspace.storageUsedBytes.toString(),
    aiTokensUsedMonth: workspace.aiTokensUsedMonth.toString(),
  };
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
