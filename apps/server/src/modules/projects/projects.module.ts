import { Module } from '@nestjs/common';
import { ProjectsController } from './presentation/projects.controller';
import { ProjectsService } from './application/projects.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';
import { RealtimeModule } from '../../gateway/realtime.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [RealtimeModule, AuditModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, WorkspaceGuard],
  exports: [ProjectsService],
})
export class ProjectsModule {}
