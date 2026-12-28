import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@ai-workspace/shared';
import { DashboardService } from '../application/dashboard.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/dashboard', version: '1' })
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  overview(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dashboard.overview(workspaceId, user.id);
  }
}
