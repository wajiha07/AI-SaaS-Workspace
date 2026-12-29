import { Module } from '@nestjs/common';
import { ProjectsController } from './presentation/projects.controller';
import { ProjectsService } from './application/projects.service';
import { TaskRemindersService } from './application/task-reminders.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';
import { RealtimeModule } from '../../gateway/realtime.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [RealtimeModule, AuditModule, NotificationsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, TaskRemindersService, WorkspaceGuard],
  exports: [ProjectsService],
})
export class ProjectsModule {}
