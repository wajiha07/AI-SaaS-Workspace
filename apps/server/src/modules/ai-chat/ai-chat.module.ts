import { Module } from '@nestjs/common';
import { AiChatController, AiToolsController } from './presentation/ai-chat.controller';
import { ChatFoldersController } from './presentation/chat-folders.controller';
import { PromptTemplatesController } from './presentation/prompt-templates.controller';
import { AiChatService } from './application/ai-chat.service';
import { ChatFoldersService } from './application/chat-folders.service';
import { PromptTemplatesService } from './application/prompt-templates.service';
import { ChatStreamingService } from './application/chat-streaming.service';
import { WorkspaceContextService } from './application/workspace-context.service';
import { PromptBuilderService } from './application/prompt-builder.service';
import { AiUsageService } from './application/ai-usage.service';
import { OpenAiAdapter } from './infrastructure/openai.adapter';
import { MockAiAdapter } from './infrastructure/mock-ai.adapter';
import { WorkspaceGuard } from '../../common/guards/workspace.guard';

@Module({
  controllers: [
    AiChatController,
    AiToolsController,
    ChatFoldersController,
    PromptTemplatesController,
  ],
  providers: [
    AiChatService,
    ChatFoldersService,
    PromptTemplatesService,
    ChatStreamingService,
    PromptBuilderService,
    WorkspaceContextService,
    AiUsageService,
    OpenAiAdapter,
    MockAiAdapter,
    WorkspaceGuard,
  ],
  exports: [AiChatService, ChatStreamingService, OpenAiAdapter, MockAiAdapter, AiUsageService],
})
export class AiChatModule {}
