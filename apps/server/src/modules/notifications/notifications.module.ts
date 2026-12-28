import { Module } from '@nestjs/common';
import { NotificationsController } from './presentation/notifications.controller';
import { NotificationsService } from './application/notifications.service';
import { RealtimeModule } from '../../gateway/realtime.module';

@Module({
  imports: [RealtimeModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
