import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspaceRole } from '@prisma/client';
import { PERMISSIONS, ROLE_PERMISSIONS, type Permission } from '@ai-workspace/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import type { AuthUser } from '../types/auth-user';

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      user?: AuthUser;
      params: Record<string, string>;
      workspaceRole?: WorkspaceRole;
      workspaceId?: string;
    }>();

    const workspaceId = request.params.workspaceId;
    if (!workspaceId) return true;

    const user = request.user;
    if (!user) throw new ForbiddenException('Not authenticated');

    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      select: { id: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId: user.id },
      },
    });

    if (!membership) {
      if (user.platformRole === 'SUPER_ADMIN' || user.platformRole === 'ADMIN') {
        request.workspaceId = workspaceId;
        request.workspaceRole = WorkspaceRole.OWNER;
        return true;
      }
      throw new ForbiddenException('Not a workspace member');
    }

    request.workspaceId = workspaceId;
    request.workspaceRole = membership.role;

    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required?.length) return true;

    const granted = new Set(ROLE_PERMISSIONS[membership.role] as readonly Permission[]);
    if (user.platformRole === 'SUPER_ADMIN') {
      granted.add(PERMISSIONS.ADMIN_ACCESS);
    }

    const missing = required.filter((p) => !granted.has(p));
    if (missing.length) {
      throw new ForbiddenException(`Missing permissions: ${missing.join(', ')}`);
    }

    return true;
  }
}
