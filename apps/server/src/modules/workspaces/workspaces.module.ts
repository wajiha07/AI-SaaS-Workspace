import { Module } from '@nestjs/common';
import { WorkspacesController } from './presentation/workspaces.controller';
import { WorkspacesService } from './application/workspaces.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  controllers: [WorkspacesController],
  providers: [WorkspacesService, WorkspaceGuard],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
