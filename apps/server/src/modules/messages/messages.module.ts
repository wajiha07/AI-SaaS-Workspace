import { Module } from '@nestjs/common';
import { MessagesController } from './presentation/messages.controller';
import { MessagesService } from './application/messages.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../../gateway/realtime.module';

@Module({
  imports: [AuditModule, NotificationsModule, RealtimeModule],
  controllers: [MessagesController],
  providers: [MessagesService, WorkspaceGuard],
  exports: [MessagesService],
})
export class MessagesModule {}
