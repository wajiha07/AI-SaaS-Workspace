import { Module } from '@nestjs/common';
import { DocumentsController } from './presentation/documents.controller';
import { DocumentsService } from './application/documents.service';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';
import { AiChatModule } from '../ai-chat/ai-chat.module';

@Module({
  imports: [AiChatModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, WorkspaceGuard],
  exports: [DocumentsService],
})
export class DocumentsModule {}
