import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PLAN_LIMITS } from '@ai-workspace/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { effectivePlan } from './effective-plan.util';

/** Enforces PLAN_LIMITS when something new is created. Existing data is never touched. */
@Injectable()
export class PlanLimitsService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCanAddMember(workspaceId: string) {
    const { plan, limits } = await this.limits(workspaceId);
    const used = await this.prisma.workspaceMember.count({ where: { workspaceId } });
    if (used >= limits.members) {
      throw limitError(`The ${plan} plan allows ${limits.members} members`);
    }
  }

  async assertCanCreateProject(workspaceId: string) {
    const { plan, limits } = await this.limits(workspaceId);
    const used = await this.prisma.project.count({ where: { workspaceId, deletedAt: null } });
    if (used >= limits.projects) {
      throw limitError(`The ${plan} plan allows ${limits.projects} projects`);
    }
  }

  async assertCanStore(workspaceId: string, addBytes: number) {
    const { plan, limits, storageUsedBytes } = await this.limits(workspaceId);
    if (Number(storageUsedBytes) + addBytes > limits.storageMb * 1024 * 1024) {
      throw limitError(`The ${plan} plan allows ${limits.storageMb} MB of storage`);
    }
  }

  /** Plans belong to workspaces, so the best plan among the user's own workspaces applies. */
  async assertCanCreateWorkspace(userId: string) {
    const owned = await this.prisma.workspace.findMany({
      where: { ownerId: userId, deletedAt: null },
      select: { planOverride: true, subscription: { select: { plan: true } } },
    });
    const allowed = Math.max(
      PLAN_LIMITS.FREE.workspaces,
      ...owned.map((w) => PLAN_LIMITS[effectivePlan(w)].workspaces),
    );
    if (owned.length >= allowed) {
      throw limitError(`Your plan allows ${allowed} workspace${allowed === 1 ? '' : 's'}`);
    }
  }

  private async limits(workspaceId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      select: {
        planOverride: true,
        storageUsedBytes: true,
        subscription: { select: { plan: true } },
      },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    const plan = effectivePlan(workspace);
    return { plan, limits: PLAN_LIMITS[plan], storageUsedBytes: workspace.storageUsedBytes };
  }
}

function limitError(reason: string) {
  return new ForbiddenException(`${reason}. Upgrade to add more.`);
}
