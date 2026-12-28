import { Module } from '@nestjs/common';
import { AuditController } from './presentation/audit.controller';
import { ActivityController } from './presentation/activity.controller';
import { AuditService } from './application/audit.service';
import { ActivityLogService } from './application/activity-log.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  controllers: [AuditController, ActivityController],
  providers: [AuditService, ActivityLogService, WorkspaceGuard],
  exports: [AuditService, ActivityLogService],
})
export class AuditModule {}
