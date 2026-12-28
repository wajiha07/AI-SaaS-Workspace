import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { WorkspaceRole } from '@prisma/client';

/** Caller's role in the current workspace, as resolved by WorkspaceGuard. */
export const CurrentWorkspaceRole = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceRole | undefined =>
    ctx.switchToHttp().getRequest<{ workspaceRole?: WorkspaceRole }>().workspaceRole,
);
