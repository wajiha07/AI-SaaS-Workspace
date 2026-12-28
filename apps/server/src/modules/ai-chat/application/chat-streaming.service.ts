import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AiChatMessage, AiCompleteResult, IAiProvider } from '../domain/ai-provider.port';
import { OpenAiAdapter } from '../infrastructure/openai.adapter';
import { MockAiAdapter } from '../infrastructure/mock-ai.adapter';
import { isRecoverableWithMock } from '../infrastructure/openai-errors';
import { PromptBuilderService } from './prompt-builder.service';
import { AiUsageService } from './ai-usage.service';
import { SearchService } from '../../search/application/search.service';
import type { SendMessageDto } from '../presentation/dto/chat.dto';

export type SseEvent =
  | { type: 'user_message'; id: string; content: string }
  | { type: 'notice'; message: string }
  | { type: 'delta'; content: string }
  | {
      type: 'done';
      assistantMessageId: string;
      content: string;
      model: string;
      usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    }
  | { type: 'error'; message: string };

@Injectable()
export class ChatStreamingService {
  private readonly logger = new Logger(ChatStreamingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly openai: OpenAiAdapter,
    private readonly mock: MockAiAdapter,
    private readonly prompts: PromptBuilderService,
    private readonly usage: AiUsageService,
    private readonly search: SearchService,
  ) {}

  private provider(): IAiProvider {
    if (this.openai.configured) return this.openai;
    return this.mock;
  }

  private friendlyError(err: unknown): string {
    return err instanceof Error ? err.message : 'AI request failed';
  }

  /** Prefer OpenAI; on billing/rate-limit, notify and stream from mock. */
  private async *streamWithFallback(
    messages: AiChatMessage[],
    model: string,
    signal: AbortSignal | undefined,
    emit: (event: SseEvent) => void,
  ) {
    const primary = this.provider();
    try {
      yield* primary.streamChat({
        messages,
        model: primary.name === 'mock' ? 'mock-gpt' : model,
        signal,
      });
      return;
    } catch (err) {
      if (primary.name === 'mock' || !isRecoverableWithMock(err)) {
        throw err;
      }
      const notice = this.friendlyError(err);
      this.logger.warn(`OpenAI unavailable — falling back to mock: ${notice}`);
      emit({ type: 'notice', message: notice });
      yield* this.mock.streamChat({
        messages,
        model: 'mock-gpt',
        signal,
      });
    }
  }

  /** Non-streaming completion that falls back to the mock when OpenAI is out of credits. */
  async completeWithFallback(
    messages: AiChatMessage[],
    model: string,
    maxTokens?: number,
  ): Promise<AiCompleteResult & { provider: string; notice?: string }> {
    const primary = this.provider();
    try {
      const result = await primary.completeChat({
        messages,
        model: primary.name === 'mock' ? 'mock-gpt' : model,
        maxTokens,
      });
      return { ...result, provider: primary.name };
    } catch (err) {
      if (primary.name === 'mock' || !isRecoverableWithMock(err)) {
        throw err;
      }
      const notice = this.friendlyError(err);
      this.logger.warn(`OpenAI unavailable — falling back to mock: ${notice}`);
      const result = await this.mock.completeChat({ messages, model: 'mock-gpt' });
      return { ...result, provider: 'mock', notice };
    }
  }

  /**
   * Streams assistant tokens over SSE. Persists user + assistant messages.
   */
  async streamMessage(
    workspaceId: string,
    chatId: string,
    ownerId: string,
    dto: SendMessageDto,
    emit: (event: SseEvent) => void,
    signal?: AbortSignal,
  ) {
    await this.usage.assertWithinQuota(workspaceId);

    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, workspaceId, ownerId, deletedAt: null },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 40,
        },
      },
    });
    if (!chat) throw new NotFoundException('Chat not found');

    const userMessage = await this.prisma.chatMessage.create({
      data: {
        chatId,
        authorId: ownerId,
        role: 'USER',
        content: dto.content,
      },
    });
    emit({ type: 'user_message', id: userMessage.id, content: userMessage.content });

    const memory = await this.workspaceMemory(workspaceId);
    const messages = this.prompts.build({
      systemPrompt: chat.systemPrompt,
      workspaceInstructions: memory.instructions,
      history: [...chat.messages].reverse().map((m) => ({ role: m.role, content: m.content })),
      userContent: dto.content,
    });

    const model = chat.model ?? memory.defaultModel ?? this.config.get<string>('openai.model', 'gpt-4o');

    let full = '';
    let finishReason: string | null = null;
    let usedModel = model;
    let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    let providerName = this.provider().name;

    try {
      for await (const chunk of this.streamWithFallback(messages, model, signal, emit)) {
        if (signal?.aborted) break;

        if (chunk.type === 'delta' && chunk.content) {
          full += chunk.content;
          emit({ type: 'delta', content: chunk.content });
        }

        if (chunk.type === 'done') {
          finishReason = chunk.finishReason ?? (signal?.aborted ? 'cancelled' : 'stop');
          usedModel = chunk.model ?? usedModel;
          if (chunk.usage) usage = chunk.usage;
          if (chunk.model === 'mock-gpt') providerName = 'mock';
        }
      }
    } catch (err) {
      if (!signal?.aborted) {
        const message = this.friendlyError(err);
        this.logger.error(message);
        if (full.trim()) {
          const partial = await this.persistAssistant(chatId, full, usedModel, 'error', usage.completionTokens);
          await this.touchChat(chatId, chat.title, dto.content);
          emit({
            type: 'done',
            assistantMessageId: partial.id,
            content: full,
            model: usedModel,
            usage,
          });
        }
        emit({ type: 'error', message });
        return;
      }
    }
    if (signal?.aborted) finishReason = 'cancelled';

    if (!usage.totalTokens) {
      usage = {
        promptTokens: Math.ceil(messages.map((m) => m.content).join('').length / 4),
        completionTokens: Math.ceil(full.length / 4),
        totalTokens: 0,
      };
      usage.totalTokens = usage.promptTokens + usage.completionTokens;
    }

    const assistant = await this.persistAssistant(
      chatId,
      full || '(no response)',
      usedModel,
      finishReason ?? 'stop',
      usage.completionTokens,
    );

    await this.touchChat(chatId, chat.title, dto.content);
    await this.usage.recordTokens(workspaceId, usage.totalTokens, {
      chatId,
      messageId: assistant.id,
      provider: providerName,
      model: usedModel,
    });

    emit({
      type: 'done',
      assistantMessageId: assistant.id,
      content: full,
      model: usedModel,
      usage,
    });
  }

  /** Non-streaming completion used by POST /messages */
  async sendMessage(
    workspaceId: string,
    chatId: string,
    ownerId: string,
    dto: SendMessageDto,
  ) {
    await this.usage.assertWithinQuota(workspaceId);

    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, workspaceId, ownerId, deletedAt: null },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 40 } },
    });
    if (!chat) throw new NotFoundException('Chat not found');

    const userMessage = await this.prisma.chatMessage.create({
      data: {
        chatId,
        authorId: ownerId,
        role: 'USER',
        content: dto.content,
      },
    });

    const memory = await this.workspaceMemory(workspaceId);
    const messages = this.prompts.build({
      systemPrompt: chat.systemPrompt,
      workspaceInstructions: memory.instructions,
      history: [...chat.messages].reverse().map((m) => ({ role: m.role, content: m.content })),
      userContent: dto.content,
    });

    const model = chat.model ?? memory.defaultModel ?? this.config.get<string>('openai.model', 'gpt-4o');

    let result;
    try {
      result = await this.completeWithFallback(messages, model);
    } catch (err) {
      throw new ServiceUnavailableException(this.friendlyError(err));
    }

    const assistantMessage = await this.persistAssistant(
      chatId,
      result.content,
      result.model,
      result.finishReason,
      result.usage.completionTokens,
    );

    await this.touchChat(chatId, chat.title, dto.content);
    await this.usage.recordTokens(workspaceId, result.usage.totalTokens, {
      chatId,
      messageId: assistantMessage.id,
      provider: result.provider,
      model: result.model,
    });

    return {
      userMessage,
      assistantMessage,
      usage: result.usage,
      provider: result.provider,
      notice: result.notice,
    };
  }

  async generateTool(
    workspaceId: string,
    ownerId: string,
    mode: 'summary' | 'email' | 'blog' | 'code',
    input: string,
  ) {
    await this.usage.assertWithinQuota(workspaceId);
    void ownerId;

    const messages = this.prompts.toolPrompt(mode, input);
    const model = this.config.get<string>('openai.model', 'gpt-4o');
    let result;
    try {
      result = await this.completeWithFallback(messages, model);
    } catch (err) {
      throw new ServiceUnavailableException(this.friendlyError(err));
    }

    await this.usage.recordTokens(workspaceId, result.usage.totalTokens, {
      tool: mode,
      provider: result.provider,
      model: result.model,
    });

    return {
      mode,
      content: result.content,
      model: result.model,
      provider: result.provider,
      notice: result.notice,
      usage: result.usage,
    };
  }

  /**
   * Regenerate an assistant message from the preceding user turn (SSE).
   */
  async regenerateMessage(
    workspaceId: string,
    chatId: string,
    ownerId: string,
    messageId: string,
    emit: (event: SseEvent) => void,
    signal?: AbortSignal,
  ) {
    await this.usage.assertWithinQuota(workspaceId);

    const chat = await this.prisma.chat.findFirst({
      where: { id: chatId, workspaceId, ownerId, deletedAt: null },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!chat) throw new NotFoundException('Chat not found');

    const target = chat.messages.find((m) => m.id === messageId);
    if (!target || target.role !== 'ASSISTANT') {
      throw new NotFoundException('Assistant message not found');
    }

    const idx = chat.messages.findIndex((m) => m.id === messageId);
    let userContent = '';
    let userIdx = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if (chat.messages[i]!.role === 'USER') {
        userContent = chat.messages[i]!.content;
        userIdx = i;
        break;
      }
    }
    if (!userContent) throw new NotFoundException('Preceding user message not found');

    // The user turn itself is appended by the prompt builder.
    const history = chat.messages.slice(0, userIdx);

    const memory = await this.workspaceMemory(workspaceId);
    const messages = this.prompts.build({
      systemPrompt: chat.systemPrompt,
      workspaceInstructions: memory.instructions,
      history: history.map((m) => ({ role: m.role, content: m.content })),
      userContent,
    });

    const model = chat.model ?? memory.defaultModel ?? this.config.get<string>('openai.model', 'gpt-4o');

    let full = '';
    let finishReason: string | null = null;
    let usedModel = model;
    let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    let providerName = this.provider().name;

    try {
      for await (const chunk of this.streamWithFallback(messages, model, signal, emit)) {
        if (signal?.aborted) break;
        if (chunk.type === 'delta' && chunk.content) {
          full += chunk.content;
          emit({ type: 'delta', content: chunk.content });
        }
        if (chunk.type === 'done') {
          finishReason = chunk.finishReason ?? (signal?.aborted ? 'cancelled' : 'stop');
          usedModel = chunk.model ?? usedModel;
          if (chunk.usage) usage = chunk.usage;
          if (chunk.model === 'mock-gpt') providerName = 'mock';
        }
      }
    } catch (err) {
      if (!signal?.aborted) {
        const message = this.friendlyError(err);
        this.logger.error(message);
        emit({ type: 'error', message });
        return;
      }
    }
    if (signal?.aborted) {
      // Stopped before any output: keep the original reply.
      if (!full.trim()) return;
      finishReason = 'cancelled';
    }

    if (!usage.totalTokens) {
      usage = {
        promptTokens: Math.ceil(messages.map((m) => m.content).join('').length / 4),
        completionTokens: Math.ceil(full.length / 4),
        totalTokens: 0,
      };
      usage.totalTokens = usage.promptTokens + usage.completionTokens;
    }

    const assistant = await this.prisma.chatMessage.create({
      data: {
        chatId,
        role: 'ASSISTANT',
        content: full || '(no response)',
        model: usedModel,
        finishReason: finishReason ?? 'stop',
        tokenCount: usage.completionTokens,
        regeneratedFrom: messageId,
      },
    });

    await this.prisma.chatMessage.delete({ where: { id: messageId } }).catch(() => undefined);
    await this.touchChat(chatId, chat.title, userContent);
    await this.usage.recordTokens(workspaceId, usage.totalTokens, {
      chatId,
      messageId: assistant.id,
      regeneratedFrom: messageId,
      provider: providerName,
      model: usedModel,
    });

    emit({
      type: 'done',
      assistantMessageId: assistant.id,
      content: full,
      model: usedModel,
      usage,
    });
  }

  async createTasksFromText(workspaceId: string, userId: string, text: string, projectId?: string) {
    await this.usage.assertWithinQuota(workspaceId);
    const memory = await this.workspaceMemory(workspaceId);
    const model = memory.defaultModel ?? this.config.get<string>('openai.model', 'gpt-4o');
    const result = await this.completeWithFallback(
      [
        {
          role: 'system',
          content:
            'Extract 1 to 8 concrete, actionable tasks. Reply with a JSON array of short title strings only. No markdown.',
        },
        { role: 'user', content: text.slice(0, 12000) },
      ],
      model,
    );

    const match = result.content.match(/\[[\s\S]*\]/);
    let titles: string[] = [];
    try {
      const parsed = JSON.parse(match?.[0] ?? '[]') as unknown;
      if (Array.isArray(parsed)) {
        titles = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 8);
      }
    } catch {
      titles = [];
    }
    if (titles.length === 0) {
      titles = text
        .split('\n')
        .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
        .filter((line) => line.length > 3)
        .slice(0, 5);
    }

    let project = projectId
      ? await this.prisma.project.findFirst({ where: { id: projectId, workspaceId, deletedAt: null } })
      : await this.prisma.project.findFirst({
          where: { workspaceId, deletedAt: null },
          orderBy: { createdAt: 'asc' },
        });
    if (!project) {
      project = await this.prisma.project.create({
        data: { workspaceId, name: 'AI Inbox', description: 'Tasks created from AI chat' },
      });
    }

    const maxPos = await this.prisma.task.aggregate({
      where: { projectId: project.id, deletedAt: null },
      _max: { position: true },
    });
    let position = maxPos._max.position ?? 0;
    const tasks = [];
    for (const title of titles) {
      position += 1;
      tasks.push(
        await this.prisma.task.create({
          data: {
            workspaceId,
            projectId: project.id,
            creatorId: userId,
            title: title.slice(0, 300),
            position,
          },
          select: { id: true, title: true, projectId: true },
        }),
      );
    }

    await this.usage.recordTokens(workspaceId, result.usage.totalTokens, {
      tool: 'tasks',
      provider: result.provider,
      model: result.model,
    });

    return {
      project: { id: project.id, name: project.name },
      tasks,
      notice: result.notice,
      model: result.model,
    };
  }

  async askWorkspace(workspaceId: string, userId: string, question: string) {
    await this.usage.assertWithinQuota(workspaceId);

    const clip = (value: string | null | undefined) =>
      (value ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);

    type Hit = {
      type: 'project' | 'task' | 'document' | 'chat';
      id: string;
      title: string;
      href: string;
      excerpt: string;
    };

    const toHits = (
      found: Awaited<ReturnType<SearchService['search']>>,
    ): Hit[] => [
      ...found.projects.map((p) => ({
        type: 'project' as const,
        id: p.id,
        title: p.name,
        href: `/projects/${p.id}`,
        excerpt: clip(p.description),
      })),
      ...found.tasks.map((t) => ({
        type: 'task' as const,
        id: t.id,
        title: t.title,
        href: `/projects/${t.projectId}`,
        excerpt: t.status,
      })),
      ...found.documents.map((d) => ({
        type: 'document' as const,
        id: d.id,
        title: d.title,
        href: `/documents/${d.id}`,
        excerpt: d.fileName,
      })),
      ...found.chats.map((c) => ({
        type: 'chat' as const,
        id: c.id,
        title: c.title,
        href: `/chat/${c.id}`,
        excerpt: '',
      })),
    ];

    const seen = new Set<string>();
    const sources: Hit[] = [];
    const absorb = (hits: Hit[]) => {
      for (const hit of hits) {
        const key = `${hit.type}:${hit.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        sources.push(hit);
        if (sources.length >= 12) return;
      }
    };

    absorb(toHits(await this.search.search(workspaceId, userId, question, 5)));
    if (sources.length < 4) {
      const words = question
        .split(/\s+/)
        .map((word) => word.replace(/[^\w]/g, ''))
        .filter((word) => word.length >= 4)
        .slice(0, 4);
      for (const word of words) {
        if (sources.length >= 12) break;
        absorb(toHits(await this.search.search(workspaceId, userId, word, 4)));
      }
    }

    const memory = await this.workspaceMemory(workspaceId);
    const model = memory.defaultModel ?? this.config.get<string>('openai.model', 'gpt-4o');
    const context =
      sources.length === 0
        ? 'No matching workspace records.'
        : sources
            .map(
              (source, index) =>
                `[${index + 1}] ${source.type}: ${source.title}${source.excerpt ? ` — ${source.excerpt}` : ''}`,
            )
            .join('\n');

    const messages: AiChatMessage[] = [
      {
        role: 'system',
        content: [
          'You answer questions about a team workspace.',
          'Use the numbered context records. Cite them as [1], [2] when you rely on them.',
          'If the context does not contain the answer, say so briefly.',
          memory.instructions
            ? `Workspace memory (always follow): ${memory.instructions}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
      { role: 'user', content: `Question: ${question}\n\nContext:\n${context}` },
    ];

    let result;
    try {
      result = await this.completeWithFallback(messages, model);
    } catch (err) {
      throw new ServiceUnavailableException(this.friendlyError(err));
    }

    await this.usage.recordTokens(workspaceId, result.usage.totalTokens, {
      tool: 'ask',
      provider: result.provider,
      model: result.model,
    });

    return {
      answer: result.content,
      sources,
      model: result.model,
      notice: result.notice,
    };
  }

  private async workspaceMemory(workspaceId: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { settings: true },
    });
    const settings = workspace?.settings;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return { instructions: null as string | null, defaultModel: null as string | null };
    }
    const ai = (settings as { ai?: { instructions?: unknown; defaultModel?: unknown } }).ai;
    return {
      instructions: typeof ai?.instructions === 'string' ? ai.instructions : null,
      defaultModel: typeof ai?.defaultModel === 'string' ? ai.defaultModel : null,
    };
  }

  private persistAssistant(
    chatId: string,
    content: string,
    model: string,
    finishReason: string | null,
    tokenCount?: number,
  ) {
    return this.prisma.chatMessage.create({
      data: {
        chatId,
        role: 'ASSISTANT',
        content,
        model,
        finishReason: finishReason ?? undefined,
        tokenCount: tokenCount ?? undefined,
      },
    });
  }

  private async touchChat(chatId: string, title: string, firstUserContent: string) {
    await this.prisma.chat.update({
      where: { id: chatId },
      data: {
        lastMessageAt: new Date(),
        title: title === 'New chat' ? firstUserContent.slice(0, 60) : undefined,
      },
    });
  }
}
