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
import { PERMISSIONS } from '@ai-workspace/shared';
import { ProjectsService } from '../application/projects.service';
import {
  CreateCommentDto,
  CreateLabelDto,
  CreateProjectDto,
  CreateSprintDto,
  CreateTaskDto,
  CreateTimeEntryDto,
  SetTaskLabelsDto,
  StartTimerDto,
  UpdateProjectDto,
  UpdateSprintDto,
  UpdateTaskDto,
} from './dto/project.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

@ApiTags('projects')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId', version: '1' })
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get('projects')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  list(@Param('workspaceId') workspaceId: string) {
    return this.projects.list(workspaceId);
  }

  @Post('projects')
  @RequirePermissions(PERMISSIONS.PROJECT_CREATE)
  create(@Param('workspaceId') workspaceId: string, @Body() dto: CreateProjectDto) {
    return this.projects.create(workspaceId, dto);
  }

  @Get('calendar/tasks')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  calendar(
    @Param('workspaceId') workspaceId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('projectId') projectId?: string,
  ) {
    const start = from ? new Date(from) : new Date(new Date().setDate(1));
    const end = to
      ? new Date(to)
      : new Date(new Date(start.getFullYear(), start.getMonth() + 1, 0));
    return this.projects.calendar(workspaceId, start, end, projectId);
  }

  @Get('calendar/unscheduled')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  unscheduled(
    @Param('workspaceId') workspaceId: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.projects.unscheduled(workspaceId, projectId);
  }

  @Get('projects/:projectId')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  get(@Param('workspaceId') workspaceId: string, @Param('projectId') projectId: string) {
    return this.projects.get(workspaceId, projectId);
  }

  @Patch('projects/:projectId')
  @RequirePermissions(PERMISSIONS.PROJECT_UPDATE)
  update(
    @Param('workspaceId') workspaceId: string,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(workspaceId, projectId, dto);
  }

  @Delete('projects/:projectId')
  @RequirePermissions(PERMISSIONS.PROJECT_DELETE)
  remove(
    @Param('workspaceId') workspaceId: string,
    @Param('projectId') projectId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.remove(workspaceId, projectId, user.id);
  }

  @Get('projects/:projectId/tasks')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listTasks(@Param('workspaceId') workspaceId: string, @Param('projectId') projectId: string) {
    return this.projects.listTasks(workspaceId, projectId);
  }

  @Post('projects/:projectId/tasks')
  @RequirePermissions(PERMISSIONS.TASK_CREATE)
  createTask(
    @Param('workspaceId') workspaceId: string,
    @Param('projectId') projectId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTaskDto,
  ) {
    return this.projects.createTask(workspaceId, projectId, user.id, dto);
  }

  @Patch('tasks/:taskId')
  @RequirePermissions(PERMISSIONS.TASK_UPDATE)
  updateTask(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.projects.updateTask(workspaceId, taskId, user.id, dto);
  }

  @Delete('tasks/:taskId')
  @RequirePermissions(PERMISSIONS.TASK_DELETE)
  removeTask(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.removeTask(workspaceId, taskId, user.id);
  }

  @Get('tasks/:taskId/comments')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listComments(@Param('workspaceId') workspaceId: string, @Param('taskId') taskId: string) {
    return this.projects.listComments(workspaceId, taskId);
  }

  @Post('tasks/:taskId/comments')
  @RequirePermissions(PERMISSIONS.TASK_UPDATE)
  addComment(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.projects.addComment(workspaceId, taskId, user.id, dto);
  }

  // Sprints
  @Get('projects/:projectId/sprints')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listSprints(@Param('workspaceId') workspaceId: string, @Param('projectId') projectId: string) {
    return this.projects.listSprints(workspaceId, projectId);
  }

  @Post('projects/:projectId/sprints')
  @RequirePermissions(PERMISSIONS.PROJECT_UPDATE)
  createSprint(
    @Param('workspaceId') workspaceId: string,
    @Param('projectId') projectId: string,
    @Body() dto: CreateSprintDto,
  ) {
    return this.projects.createSprint(workspaceId, projectId, dto);
  }

  @Patch('projects/:projectId/sprints/:sprintId')
  @RequirePermissions(PERMISSIONS.PROJECT_UPDATE)
  updateSprint(
    @Param('workspaceId') workspaceId: string,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
    @Body() dto: UpdateSprintDto,
  ) {
    return this.projects.updateSprint(workspaceId, projectId, sprintId, dto);
  }

  @Delete('projects/:projectId/sprints/:sprintId')
  @RequirePermissions(PERMISSIONS.PROJECT_UPDATE)
  removeSprint(
    @Param('workspaceId') workspaceId: string,
    @Param('projectId') projectId: string,
    @Param('sprintId') sprintId: string,
  ) {
    return this.projects.removeSprint(workspaceId, projectId, sprintId);
  }

  // Labels
  @Get('labels')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listLabels(
    @Param('workspaceId') workspaceId: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.projects.listLabels(workspaceId, projectId);
  }

  @Post('labels')
  @RequirePermissions(PERMISSIONS.PROJECT_UPDATE)
  createLabel(@Param('workspaceId') workspaceId: string, @Body() dto: CreateLabelDto) {
    return this.projects.createLabel(workspaceId, dto);
  }

  @Post('tasks/:taskId/labels')
  @RequirePermissions(PERMISSIONS.TASK_UPDATE)
  setLabels(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @Body() dto: SetTaskLabelsDto,
  ) {
    return this.projects.setTaskLabels(workspaceId, taskId, dto.labelIds);
  }

  // Time tracking
  @Get('tasks/:taskId/time-entries')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  listTime(@Param('workspaceId') workspaceId: string, @Param('taskId') taskId: string) {
    return this.projects.listTimeEntries(workspaceId, taskId);
  }

  @Post('tasks/:taskId/time-entries/start')
  @RequirePermissions(PERMISSIONS.TASK_UPDATE)
  startTimer(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: StartTimerDto,
  ) {
    return this.projects.startTimer(workspaceId, taskId, user.id, dto.note);
  }

  @Post('tasks/:taskId/time-entries/stop')
  @RequirePermissions(PERMISSIONS.TASK_UPDATE)
  stopTimer(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.projects.stopTimer(workspaceId, taskId, user.id);
  }

  @Post('tasks/:taskId/time-entries')
  @RequirePermissions(PERMISSIONS.TASK_UPDATE)
  addTime(
    @Param('workspaceId') workspaceId: string,
    @Param('taskId') taskId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTimeEntryDto,
  ) {
    return this.projects.addTimeEntry(workspaceId, taskId, user.id, dto);
  }
}
