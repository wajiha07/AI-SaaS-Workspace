import { Module } from '@nestjs/common';
import { DashboardController } from './presentation/dashboard.controller';
import { DashboardService } from './application/dashboard.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  controllers: [DashboardController],
  providers: [DashboardService, WorkspaceGuard],
  exports: [DashboardService],
})
export class DashboardModule {}
