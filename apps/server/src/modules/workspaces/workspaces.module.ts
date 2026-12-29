import { Module } from '@nestjs/common';
import { WorkspacesController } from './presentation/workspaces.controller';
import { WorkspacesService } from './application/workspaces.service';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../../gateway/realtime.module';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  imports: [AuthModule, NotificationsModule, RealtimeModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesService, WorkspaceGuard],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
