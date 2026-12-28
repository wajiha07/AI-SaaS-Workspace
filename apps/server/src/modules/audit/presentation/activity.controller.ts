import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@ai-workspace/shared';
import { ActivityLogService } from '../application/activity-log.service';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';

@ApiTags('activity')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/activity', version: '1' })
export class ActivityController {
  constructor(private readonly activity: ActivityLogService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  list(@Param('workspaceId') workspaceId: string, @Query('take') take?: string) {
    return this.activity.list(workspaceId, take ? Number(take) : 50);
  }
}
