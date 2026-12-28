import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { PERMISSIONS } from '@ai-workspace/shared';
import { SearchService } from '../application/search.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

class SearchQueryDto {
  @IsString()
  @MinLength(1)
  q!: string;
}

@ApiTags('search')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/search', version: '1' })
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  run(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Query() query: SearchQueryDto,
  ) {
    return this.search.search(workspaceId, user.id, query.q);
  }
}
