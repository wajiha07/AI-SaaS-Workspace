import { Module } from '@nestjs/common';
import { SearchController } from './presentation/search.controller';
import { SearchService } from './application/search.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  controllers: [SearchController],
  providers: [SearchService, WorkspaceGuard],
  exports: [SearchService],
})
export class SearchModule {}
