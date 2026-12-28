import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PERMISSIONS } from '@ai-workspace/shared';
import { TeamsService } from '../application/teams.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

class CreateTeamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

class UpdateTeamDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

class AddMemberDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  role?: string;
}

@ApiTags('teams')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/teams', version: '1' })
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  list(@Param('workspaceId') workspaceId: string) {
    return this.teams.list(workspaceId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTeamDto,
  ) {
    return this.teams.create(workspaceId, user.id, dto);
  }

  @Get(':teamId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  get(@Param('workspaceId') workspaceId: string, @Param('teamId') teamId: string) {
    return this.teams.get(workspaceId, teamId);
  }

  @Patch(':teamId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  update(
    @Param('workspaceId') workspaceId: string,
    @Param('teamId') teamId: string,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teams.update(workspaceId, teamId, dto);
  }

  @Delete(':teamId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  remove(@Param('workspaceId') workspaceId: string, @Param('teamId') teamId: string) {
    return this.teams.remove(workspaceId, teamId);
  }

  @Post(':teamId/members')
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  addMember(
    @Param('workspaceId') workspaceId: string,
    @Param('teamId') teamId: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.teams.addMember(workspaceId, teamId, dto.userId, dto.role);
  }

  @Delete(':teamId/members/:userId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  removeMember(
    @Param('workspaceId') workspaceId: string,
    @Param('teamId') teamId: string,
    @Param('userId') userId: string,
  ) {
    return this.teams.removeMember(workspaceId, teamId, userId);
  }
}
