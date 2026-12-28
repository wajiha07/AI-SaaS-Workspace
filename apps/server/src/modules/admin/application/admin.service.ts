import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  currentPeriodStart,
  tokensUsedThisPeriod,
} from '../../../common/utils/usage-period.util';
import { offsetMeta } from '../../../common/dto/pagination.dto';
import type {
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
  UpdateFeatureFlagDto,
  UpdateUserRoleDto,
  UpdateWorkspacePlanDto,
} from '../presentation/dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard() {
    const since30 = daysAgo(30);
    const [
      users,
      workspaces,
      subscriptions,
      activeSubs,
      chats,
      documents,
      aiTokenAgg,
      planGroups,
      recentUsers,
      recentWorkspaces,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.workspace.count({ where: { deletedAt: null } }),
      this.prisma.subscription.count(),
      this.prisma.subscription.count({ where: { status: 'ACTIVE' } }),
      this.prisma.chat.count({ where: { deletedAt: null } }),
      this.prisma.document.count({ where: { deletedAt: null } }),
      this.prisma.workspace.aggregate({
        _sum: { aiTokensUsedMonth: true },
        where: { deletedAt: null, usagePeriodStart: { gte: currentPeriodStart() } },
      }),
      this.prisma.subscription.groupBy({
        by: ['plan'],
        _count: { _all: true },
      }),
      this.prisma.user.count({
        where: { deletedAt: null, createdAt: { gte: since30 } },
      }),
      this.prisma.workspace.count({
        where: { deletedAt: null, createdAt: { gte: since30 } },
      }),
    ]);

    const signups = await this.prisma.user.findMany({
      where: { createdAt: { gte: since30 }, deletedAt: null },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const plans: Record<string, number> = { FREE: 0, PRO: 0, ENTERPRISE: 0 };
    for (const row of planGroups) {
      plans[row.plan] = row._count._all;
    }

    return {
      users,
      workspaces,
      subscriptions,
      activeSubs,
      chats,
      documents,
      aiTokensUsedMonth: Number(aiTokenAgg._sum.aiTokensUsedMonth ?? 0),
      plans,
      last30Days: {
        newUsers: recentUsers,
        newWorkspaces: recentWorkspaces,
      },
      signupSeries: buildDailyCounts(signups.map((u) => u.createdAt), 30),
    };
  }

  async listUsers(opts: {
    page?: number;
    pageSize?: number;
    q?: string;
    role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  }) {
    const page = opts.page ?? 1;
    const pageSize = opts.pageSize ?? 20;
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (opts.role) where.platformRole = opts.role;
    if (opts.q?.trim()) {
      const q = opts.q.trim();
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          email: true,
          name: true,
          platformRole: true,
          emailVerifiedAt: true,
          twoFactorEnabled: true,
          createdAt: true,
          lastLoginAt: true,
          _count: { select: { memberships: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, ...offsetMeta(page, pageSize, total) };
  }

  async updateUserRole(
    actorId: string,
    actorRole: string,
    userId: string,
    dto: UpdateUserRoleDto,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');

    if (dto.platformRole === 'SUPER_ADMIN' && actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can grant SUPER_ADMIN');
    }
    if (user.platformRole === 'SUPER_ADMIN' && actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can modify SUPER_ADMIN users');
    }
    if (userId === actorId && dto.platformRole === 'USER') {
      throw new ForbiddenException('Cannot demote yourself');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { platformRole: dto.platformRole },
      select: {
        id: true,
        email: true,
        name: true,
        platformRole: true,
        updatedAt: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'ROLE_CHANGE',
        resource: 'user',
        resourceId: userId,
        metadata: {
          from: user.platformRole,
          to: dto.platformRole,
        },
      },
    });

    return updated;
  }

  async softDeleteUser(actorId: string, actorRole: string, userId: string) {
    if (userId === actorId) {
      throw new ForbiddenException('Cannot delete yourself');
    }
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.platformRole === 'SUPER_ADMIN' && actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Cannot delete SUPER_ADMIN');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'DELETE',
        resource: 'user',
        resourceId: userId,
        metadata: { email: user.email },
      },
    });
    return { success: true };
  }

  async listWorkspaces(opts: { page?: number; pageSize?: number; q?: string }) {
    const page = opts.page ?? 1;
    const pageSize = opts.pageSize ?? 20;
    const where: Prisma.WorkspaceWhereInput = { deletedAt: null };
    if (opts.q?.trim()) {
      const q = opts.q.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.workspace.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          slug: true,
          planOverride: true,
          aiTokensUsedMonth: true,
          usagePeriodStart: true,
          storageUsedBytes: true,
          createdAt: true,
          owner: { select: { id: true, email: true, name: true } },
          subscription: {
            select: { plan: true, status: true, seats: true },
          },
          _count: { select: { members: true, projects: true, chats: true } },
        },
      }),
      this.prisma.workspace.count({ where }),
    ]);

    return {
      items: items.map((w) => ({
        ...w,
        aiTokensUsedMonth: tokensUsedThisPeriod(w).toString(),
        storageUsedBytes: w.storageUsedBytes.toString(),
        effectivePlan: w.planOverride ?? w.subscription?.plan ?? 'FREE',
      })),
      ...offsetMeta(page, pageSize, total),
    };
  }

  async updateWorkspacePlan(
    actorId: string,
    workspaceId: string,
    dto: UpdateWorkspacePlanDto,
  ) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { planOverride: dto.planOverride === undefined ? undefined : dto.planOverride },
      include: { subscription: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        workspaceId,
        action: 'UPDATE',
        resource: 'workspace',
        resourceId: workspaceId,
        metadata: { planOverride: dto.planOverride ?? null },
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      planOverride: updated.planOverride,
      subscription: updated.subscription,
      effectivePlan: updated.planOverride ?? updated.subscription?.plan ?? 'FREE',
    };
  }

  listFeatureFlags() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }

  async updateFeatureFlag(actorId: string, flagId: string, dto: UpdateFeatureFlagDto) {
    const flag = await this.prisma.featureFlag.findUnique({ where: { id: flagId } });
    if (!flag) throw new NotFoundException('Feature flag not found');

    const updated = await this.prisma.featureFlag.update({
      where: { id: flagId },
      data: {
        enabled: dto.enabled,
        rolloutPct: dto.rolloutPct,
        description: dto.description,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'UPDATE',
        resource: 'feature_flag',
        resourceId: flagId,
        metadata: { key: flag.key, ...dto },
      },
    });

    return updated;
  }

  listAnnouncements() {
    return this.prisma.announcement.findMany({ orderBy: { createdAt: 'desc' } });
  }

  createAnnouncement(actorId: string, dto: CreateAnnouncementDto) {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.announcement.create({
        data: {
          title: dto.title,
          body: dto.body,
          isActive: dto.isActive ?? true,
          audience: dto.audience ?? 'all',
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'CREATE',
          resource: 'announcement',
          resourceId: created.id,
          metadata: { title: created.title },
        },
      });
      return created;
    });
  }

  async updateAnnouncement(actorId: string, id: string, dto: UpdateAnnouncementDto) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Announcement not found');

    const updated = await this.prisma.announcement.update({
      where: { id },
      data: {
        title: dto.title,
        body: dto.body,
        isActive: dto.isActive,
        audience: dto.audience,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'UPDATE',
        resource: 'announcement',
        resourceId: id,
        metadata: { ...dto },
      },
    });

    return updated;
  }

  async listSubscriptions(page = 1, pageSize = 20) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.subscription.findMany({
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          workspace: { select: { id: true, name: true, slug: true } },
        },
      }),
      this.prisma.subscription.count(),
    ]);
    return { items, ...offsetMeta(page, pageSize, total) };
  }

  async listPayments(page = 1, pageSize = 20) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          workspace: { select: { id: true, name: true, slug: true } },
        },
      }),
      this.prisma.payment.count(),
    ]);
    return { items, ...offsetMeta(page, pageSize, total) };
  }

  async listAuditLogs(page = 1, pageSize = 50) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: { select: { id: true, name: true, email: true } },
          workspace: { select: { id: true, name: true, slug: true } },
        },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { items, ...offsetMeta(page, pageSize, total) };
  }

  async analytics() {
    const dash = await this.dashboard();
    const usageTop = await this.prisma.workspace.findMany({
      where: { deletedAt: null, usagePeriodStart: { gte: currentPeriodStart() } },
      orderBy: { aiTokensUsedMonth: 'desc' },
      take: 10,
      select: {
        id: true,
        name: true,
        slug: true,
        aiTokensUsedMonth: true,
        subscription: { select: { plan: true } },
        planOverride: true,
      },
    });

    return {
      ...dash,
      topWorkspacesByTokens: usageTop.map((w) => ({
        id: w.id,
        name: w.name,
        slug: w.slug,
        aiTokensUsedMonth: Number(w.aiTokensUsedMonth),
        plan: w.planOverride ?? w.subscription?.plan ?? 'FREE',
      })),
    };
  }
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function buildDailyCounts(dates: Date[], days: number): Array<{ date: string; count: number }> {
  const map = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    map.set(d.toISOString().slice(0, 10), 0);
  }
  for (const dt of dates) {
    const key = dt.toISOString().slice(0, 10);
    if (map.has(key)) map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()].map(([date, count]) => ({ date, count }));
}
