import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from '../application/admin.service';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { OffsetPaginationDto } from '../../../common/dto/pagination.dto';
import type { AuthUser } from '../../../common/types/auth-user';
import {
  AdminUserQueryDto,
  AdminWorkspaceQueryDto,
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
  UpdateFeatureFlagDto,
  UpdateUserRoleDto,
  UpdateWorkspacePlanDto,
} from './dto/admin.dto';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller({ path: 'admin', version: '1' })
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard')
  dashboard() {
    return this.admin.dashboard();
  }

  @Get('analytics')
  analytics() {
    return this.admin.analytics();
  }

  @Get('users')
  users(@Query() query: AdminUserQueryDto) {
    return this.admin.listUsers({
      page: query.page,
      pageSize: query.pageSize,
      q: query.q,
      role: query.role,
    });
  }

  @Patch('users/:userId/role')
  updateUserRole(
    @CurrentUser() user: AuthUser,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.admin.updateUserRole(user.id, user.platformRole, userId, dto);
  }

  @Delete('users/:userId')
  deleteUser(@CurrentUser() user: AuthUser, @Param('userId') userId: string) {
    return this.admin.softDeleteUser(user.id, user.platformRole, userId);
  }

  @Get('workspaces')
  workspaces(@Query() query: AdminWorkspaceQueryDto) {
    return this.admin.listWorkspaces({
      page: query.page,
      pageSize: query.pageSize,
      q: query.q,
    });
  }

  @Patch('workspaces/:workspaceId/plan')
  updateWorkspacePlan(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: UpdateWorkspacePlanDto,
  ) {
    return this.admin.updateWorkspacePlan(user.id, workspaceId, dto);
  }

  @Get('feature-flags')
  flags() {
    return this.admin.listFeatureFlags();
  }

  @Patch('feature-flags/:flagId')
  updateFlag(
    @CurrentUser() user: AuthUser,
    @Param('flagId') flagId: string,
    @Body() dto: UpdateFeatureFlagDto,
  ) {
    return this.admin.updateFeatureFlag(user.id, flagId, dto);
  }

  @Get('announcements')
  announcements() {
    return this.admin.listAnnouncements();
  }

  @Post('announcements')
  createAnnouncement(@CurrentUser() user: AuthUser, @Body() dto: CreateAnnouncementDto) {
    return this.admin.createAnnouncement(user.id, dto);
  }

  @Patch('announcements/:id')
  updateAnnouncement(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    return this.admin.updateAnnouncement(user.id, id, dto);
  }

  @Get('subscriptions')
  subscriptions(@Query() query: OffsetPaginationDto) {
    return this.admin.listSubscriptions(query.page ?? 1, query.pageSize ?? 20);
  }

  @Get('payments')
  payments(@Query() query: OffsetPaginationDto) {
    return this.admin.listPayments(query.page ?? 1, query.pageSize ?? 20);
  }

  @Get('logs')
  logs(@Query() query: OffsetPaginationDto) {
    return this.admin.listAuditLogs(query.page ?? 1, query.pageSize ?? 50);
  }
}
