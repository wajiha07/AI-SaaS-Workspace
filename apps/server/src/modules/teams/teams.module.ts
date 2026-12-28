import { Module } from '@nestjs/common';
import { TeamsController } from './presentation/teams.controller';
import { TeamsService } from './application/teams.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [TeamsController],
  providers: [TeamsService, WorkspaceGuard],
  exports: [TeamsService],
})
export class TeamsModule {}
