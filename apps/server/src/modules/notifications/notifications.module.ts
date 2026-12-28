import { Module } from '@nestjs/common';
import { NotificationsController } from './presentation/notifications.controller';
import { NotificationsService } from './application/notifications.service';
import { AuthModule } from '../auth/auth.module';
import { RealtimeModule } from '../../gateway/realtime.module';

@Module({
  imports: [RealtimeModule, AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
