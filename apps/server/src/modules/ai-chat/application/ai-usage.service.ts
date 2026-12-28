import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PLAN_LIMITS, type PlanTier } from '@ai-workspace/shared';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class AiUsageService {
  constructor(private readonly prisma: PrismaService) {}

  async assertWithinQuota(workspaceId: string): Promise<{ plan: PlanTier; used: number; limit: number }> {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: { subscription: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const plan = (workspace.planOverride ??
      workspace.subscription?.plan ??
      'FREE') as PlanTier;
    const limit = PLAN_LIMITS[plan].aiTokensPerMonth;
    const used = Number(workspace.aiTokensUsedMonth);

    if (Number.isFinite(limit) && used >= limit) {
      throw new ForbiddenException(
        `AI token quota exceeded for ${plan} plan (${used}/${limit}). Upgrade to continue.`,
      );
    }

    return { plan, used, limit: Number.isFinite(limit) ? limit : Number.MAX_SAFE_INTEGER };
  }

  async recordTokens(
    workspaceId: string,
    totalTokens: number,
    metadata: Prisma.InputJsonValue = {},
  ) {
    if (totalTokens <= 0) return;

    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

    await this.prisma.$transaction([
      this.prisma.workspace.update({
        where: { id: workspaceId },
        data: { aiTokensUsedMonth: { increment: totalTokens } },
      }),
      this.prisma.usageRecord.create({
        data: {
          workspaceId,
          metric: 'AI_TOKENS',
          quantity: BigInt(totalTokens),
          periodStart,
          periodEnd,
          metadata,
        },
      }),
    ]);
  }
}
