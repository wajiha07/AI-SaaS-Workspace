import { Module } from '@nestjs/common';
import {
  BillingController,
  StripeWebhookController,
} from './presentation/billing.controller';
import { BillingService } from './application/billing.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  imports: [NotificationsModule],
  controllers: [BillingController, StripeWebhookController],
  providers: [BillingService, WorkspaceGuard],
  exports: [BillingService],
})
export class BillingModule {}
