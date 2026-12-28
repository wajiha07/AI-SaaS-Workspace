import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@ai-workspace/shared';
import type { Response } from 'express';
import { AiChatService } from '../application/ai-chat.service';
import { ChatStreamingService, type SseEvent } from '../application/chat-streaming.service';
import { AiUsageService } from '../application/ai-usage.service';
import {
  AiGenerateDto,
  AskWorkspaceDto,
  CreateTasksFromTextDto,
  CreateChatDto,
  MoveChatDto,
  RenameChatDto,
  SendMessageDto,
} from './dto/chat.dto';
import {
  FEATURE_FLAGS,
  FeatureFlagsService,
} from '../../../common/feature-flags/feature-flags.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { WorkspaceGuard } from '../../../common/guards/workspace.guard';
import type { AuthUser } from '../../../common/types/auth-user';

@ApiTags('ai-chat')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/chats', version: '1' })
export class AiChatController {
  constructor(
    private readonly chats: AiChatService,
    private readonly streaming: ChatStreamingService,
    private readonly usage: AiUsageService,
    private readonly flags: FeatureFlagsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CHAT_READ)
  list(@Param('workspaceId') workspaceId: string, @CurrentUser() user: AuthUser) {
    return this.chats.list(workspaceId, user.id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateChatDto,
  ) {
    return this.chats.create(workspaceId, user.id, dto);
  }

  @Get(':chatId')
  @RequirePermissions(PERMISSIONS.CHAT_READ)
  get(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chats.get(workspaceId, chatId, user.id);
  }

  @Patch(':chatId')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  update(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: RenameChatDto,
  ) {
    if (dto.title && Object.keys(dto).length === 1) {
      return this.chats.rename(workspaceId, chatId, user.id, { title: dto.title });
    }
    return this.chats.updateSettings(workspaceId, chatId, user.id, dto);
  }

  @Post(':chatId/pin')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  pin(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chats.pin(workspaceId, chatId, user.id, true);
  }

  @Delete(':chatId/pin')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  unpin(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chats.pin(workspaceId, chatId, user.id, false);
  }

  @Post(':chatId/move')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  move(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: MoveChatDto,
  ) {
    return this.chats.moveToFolder(workspaceId, chatId, user.id, dto.folderId ?? null);
  }

  @Get(':chatId/export')
  @RequirePermissions(PERMISSIONS.CHAT_READ)
  export(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chats.exportMarkdown(workspaceId, chatId, user.id);
  }

  @Delete(':chatId')
  @RequirePermissions(PERMISSIONS.CHAT_DELETE)
  remove(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.chats.remove(workspaceId, chatId, user.id);
  }

  @Post(':chatId/messages')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  sendMessage(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SendMessageDto,
  ) {
    return this.streaming.sendMessage(workspaceId, chatId, user.id, dto);
  }

  @Post(':chatId/messages/stream')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  async streamMessage(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SendMessageDto,
    @Res() res: Response,
  ) {
    // Fail with JSON Problem Details before opening the SSE pipe.
    await this.usage.assertWithinQuota(workspaceId);
    const sendDeltas = await this.flags.isEnabled(FEATURE_FLAGS.AI_STREAMING, workspaceId, true);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abort = new AbortController();
    const onClose = () => abort.abort();
    // `req` closes once its body is read; only `res` signals a client disconnect.
    res.on('close', onClose);

    const write = (event: SseEvent) => {
      if (res.writableEnded) return;
      // With streaming off the client still gets the full reply in the `done` event.
      if (event.type === 'delta' && !sendDeltas) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await this.streaming.streamMessage(
        workspaceId,
        chatId,
        user.id,
        dto,
        write,
        abort.signal,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Stream failed';
      write({ type: 'error', message });
    } finally {
      res.off('close', onClose);
      if (!res.writableEnded) res.end();
    }
  }

  @Post(':chatId/messages/:messageId/regenerate/stream')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  async regenerateStream(
    @Param('workspaceId') workspaceId: string,
    @Param('chatId') chatId: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    await this.usage.assertWithinQuota(workspaceId);
    const sendDeltas = await this.flags.isEnabled(FEATURE_FLAGS.AI_STREAMING, workspaceId, true);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abort = new AbortController();
    const onClose = () => abort.abort();
    // `req` closes once its body is read; only `res` signals a client disconnect.
    res.on('close', onClose);

    const write = (event: SseEvent) => {
      if (res.writableEnded) return;
      // With streaming off the client still gets the full reply in the `done` event.
      if (event.type === 'delta' && !sendDeltas) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await this.streaming.regenerateMessage(
        workspaceId,
        chatId,
        user.id,
        messageId,
        write,
        abort.signal,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Regenerate failed';
      write({ type: 'error', message });
    } finally {
      res.off('close', onClose);
      if (!res.writableEnded) res.end();
    }
  }
}

@ApiTags('ai')
@ApiBearerAuth()
@UseGuards(WorkspaceGuard)
@Controller({ path: 'workspaces/:workspaceId/ai', version: '1' })
export class AiToolsController {
  constructor(private readonly streaming: ChatStreamingService) {}

  @Post('generate')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  generate(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AiGenerateDto,
  ) {
    return this.streaming.generateTool(workspaceId, user.id, dto.mode, dto.input);
  }

  @Post('tasks')
  @RequirePermissions(PERMISSIONS.TASK_CREATE)
  createTasks(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTasksFromTextDto,
  ) {
    return this.streaming.createTasksFromText(workspaceId, user.id, dto.text, dto.projectId);
  }

  @Post('ask')
  @RequirePermissions(PERMISSIONS.CHAT_WRITE)
  ask(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: AskWorkspaceDto,
  ) {
    return this.streaming.askWorkspace(workspaceId, user.id, dto.question);
  }
}
