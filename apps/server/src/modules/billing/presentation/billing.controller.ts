import { Body, Controller, Get, Headers, Param, Post, RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PERMISSIONS } from '@ai-workspace/shared';
import { BillingService } from '../application/billing.service';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import { Public } from '../../../common/decorators/public.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../../common/types/auth-user';

class CheckoutDto {
  @ApiProperty({ enum: ['PRO', 'ENTERPRISE'] })
  @IsIn(['PRO', 'ENTERPRISE'])
  plan!: 'PRO' | 'ENTERPRISE';
}

@ApiTags('billing')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/billing', version: '1' })
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('subscription')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  subscription(@Param('workspaceId') workspaceId: string) {
    return this.billing.getSubscription(workspaceId);
  }

  @Get('invoices')
  @RequirePermissions(PERMISSIONS.WORKSPACE_BILLING)
  invoices(@Param('workspaceId') workspaceId: string) {
    return this.billing.listInvoices(workspaceId);
  }

  @Get('payments')
  @RequirePermissions(PERMISSIONS.WORKSPACE_BILLING)
  payments(@Param('workspaceId') workspaceId: string) {
    return this.billing.listPayments(workspaceId);
  }

  @Get('usage')
  @RequirePermissions(PERMISSIONS.WORKSPACE_READ)
  usage(@Param('workspaceId') workspaceId: string) {
    return this.billing.usage(workspaceId);
  }

  @Post('checkout')
  @RequirePermissions(PERMISSIONS.WORKSPACE_BILLING)
  checkout(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CheckoutDto,
  ) {
    return this.billing.createCheckoutSession(workspaceId, user.id, dto.plan);
  }

  @Post('portal')
  @RequirePermissions(PERMISSIONS.WORKSPACE_BILLING)
  portal(@Param('workspaceId') workspaceId: string) {
    return this.billing.createPortalSession(workspaceId);
  }
}

@ApiTags('webhooks')
@Controller({ path: 'webhooks', version: '1' })
export class StripeWebhookController {
  constructor(private readonly billing: BillingService) {}

  @Public()
  @Post('stripe')
  stripe(
    @Req() req: RawBodyRequest<Request & { rawBody?: Buffer }>,
    @Headers('stripe-signature') signature: string,
  ) {
    const raw = req.rawBody;
    if (!raw || !signature) {
      return { received: false, error: 'Missing body or signature' };
    }
    return this.billing.handleWebhook(raw, signature);
  }
}
