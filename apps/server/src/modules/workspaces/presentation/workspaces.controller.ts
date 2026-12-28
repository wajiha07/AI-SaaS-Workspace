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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WorkspaceRole } from '@prisma/client';
import { PERMISSIONS } from '@ai-workspace/shared';
import { WorkspacesService } from '../application/workspaces.service';
import {
  AcceptInviteDto,
  CreateWorkspaceDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  UpdateAiProfileDto,
  UpdateWorkspaceDto,
} from './dto/workspace.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { CurrentWorkspaceRole } from '../../../common/decorators/workspace-role.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

@ApiTags('workspaces')
@ApiBearerAuth()
@Controller({ path: 'workspaces', version: '1' })
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.workspaces.listForUser(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateWorkspaceDto) {
    return this.workspaces.create(user.id, dto);
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  get(@Param('workspaceId') workspaceId: string) {
    return this.workspaces.get(workspaceId);
  }

  @Patch(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  update(@Param('workspaceId') workspaceId: string, @Body() dto: UpdateWorkspaceDto) {
    return this.workspaces.update(workspaceId, dto);
  }

  @Get(':workspaceId/ai-profile')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  aiProfile(@Param('workspaceId') workspaceId: string) {
    return this.workspaces.getAiProfile(workspaceId);
  }

  @Patch(':workspaceId/ai-profile')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_UPDATE)
  updateAiProfile(
    @Param('workspaceId') workspaceId: string,
    @Body() dto: UpdateAiProfileDto,
  ) {
    return this.workspaces.updateAiProfile(workspaceId, dto);
  }

  @Delete(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_DELETE)
  remove(@Param('workspaceId') workspaceId: string, @CurrentUser() user: AuthUser) {
    return this.workspaces.remove(workspaceId, user.id);
  }

  @Get(':workspaceId/members')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  members(@Param('workspaceId') workspaceId: string) {
    return this.workspaces.listMembers(workspaceId);
  }

  @Post(':workspaceId/invites')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_INVITE)
  invite(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: InviteMemberDto,
  ) {
    return this.workspaces.invite(workspaceId, user.id, dto);
  }

  @Get(':workspaceId/invites')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_INVITE)
  listInvites(@Param('workspaceId') workspaceId: string) {
    return this.workspaces.listInvites(workspaceId);
  }

  @Post('invites/accept')
  acceptInvite(
    @CurrentUser() user: AuthUser,
    @Body() body: AcceptInviteDto,
  ) {
    return this.workspaces.acceptInvite(user.id, user.email, body.token);
  }

  @Patch(':workspaceId/members/:userId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_INVITE)
  updateRole(
    @Param('workspaceId') workspaceId: string,
    @Param('userId') userId: string,
    @CurrentWorkspaceRole() actorRole: WorkspaceRole,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspaces.updateMemberRole(workspaceId, userId, dto, actorRole);
  }

  @Delete(':workspaceId/members/:userId')
  @UseGuards(WorkspaceGuard)
  @RequirePermissions(PERMISSIONS.WORKSPACE_INVITE)
  removeMember(
    @Param('workspaceId') workspaceId: string,
    @Param('userId') userId: string,
  ) {
    return this.workspaces.removeMember(workspaceId, userId);
  }
}
