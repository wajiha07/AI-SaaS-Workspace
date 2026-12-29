import { Module } from '@nestjs/common';
import { NotificationsController } from './presentation/notifications.controller';
import { MentionsService } from './application/mentions.service';
import { NotificationsService } from './application/notifications.service';
import { AuthModule } from '../auth/auth.module';
import { RealtimeModule } from '../../gateway/realtime.module';

@Module({
  imports: [RealtimeModule, AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, MentionsService],
  exports: [NotificationsService, MentionsService],
})
export class NotificationsModule {}
