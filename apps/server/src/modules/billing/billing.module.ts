import { Module } from '@nestjs/common';
import {
  BillingController,
  StripeWebhookController,
} from './presentation/billing.controller';
import { BillingService } from './application/billing.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  controllers: [BillingController, StripeWebhookController],
  providers: [BillingService, WorkspaceGuard],
  exports: [BillingService],
})
export class BillingModule {}
