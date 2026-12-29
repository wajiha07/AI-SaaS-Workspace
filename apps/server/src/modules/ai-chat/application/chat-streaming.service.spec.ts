import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { AiStreamOptions } from '../domain/ai-provider.port';
import type { MockAiAdapter } from '../infrastructure/mock-ai.adapter';
import type { OpenAiAdapter } from '../infrastructure/openai.adapter';
import type { AiUsageService } from './ai-usage.service';
import { ChatStreamingService, citedNumbers } from './chat-streaming.service';
import type { WorkspaceContextService } from './workspace-context.service';
import { PromptBuilderService } from './prompt-builder.service';

type Row = { id: string; role: string; content: string };

/** `rows` is what the database returns for the chat's messages. */
function setup(rows: Row[], onDelta?: () => void) {
  const sent: AiStreamOptions[] = [];
  const findFirst = jest.fn(async () => ({ id: 'c', title: 'T', messages: rows }));
  const create = jest.fn(async ({ data }: { data: object }) => ({ id: 'new', ...data }));
  const remove = jest.fn(async () => ({}));
  const recordTokens = jest.fn();
  const openai = {
    name: 'openai',
    configured: true,
    async *streamChat(options: AiStreamOptions) {
      sent.push(options);
      yield { type: 'delta', content: 'partial' };
      onDelta?.();
      if (options.signal?.aborted) throw new Error('This operation was aborted');
      yield { type: 'done', finishReason: 'stop', model: 'gpt-4o' };
    },
  };
  const service = new ChatStreamingService(
    {
      chat: { findFirst, update: jest.fn() },
      chatMessage: { create, delete: remove },
      workspace: { findUnique: async () => null },
    } as unknown as PrismaService,
    { get: () => 'gpt-4o' } as unknown as ConfigService,
    openai as unknown as OpenAiAdapter,
    {} as MockAiAdapter,
    new PromptBuilderService(),
    { assertWithinQuota: jest.fn(), recordTokens } as unknown as AiUsageService,
    {} as WorkspaceContextService,
  );
  return { service, sent, findFirst, create, remove, recordTokens };
}

describe('ChatStreamingService', () => {
  it('sends the most recent messages, oldest first', async () => {
    const { service, sent, findFirst } = setup([
      { id: '2', role: 'ASSISTANT', content: 'newer' },
      { id: '1', role: 'USER', content: 'older' },
    ]);
    await service.streamMessage('w', 'c', 'u', { content: 'now' }, jest.fn());
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: { messages: { orderBy: { createdAt: 'desc' }, take: 40 } },
      }),
    );
    expect(sent[0]!.messages.slice(1).map((m) => m.content)).toEqual(['older', 'newer', 'now']);
  });

  it('saves a stopped reply as cancelled and records its tokens', async () => {
    const abort = new AbortController();
    const { service, create, recordTokens } = setup([], () => abort.abort());
    const emit = jest.fn();
    await service.streamMessage('w', 'c', 'u', { content: 'now' }, emit, abort.signal);
    expect(create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ content: 'partial', finishReason: 'cancelled' }),
    });
    expect(recordTokens).toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
  });

  it('sends the user turn once when regenerating', async () => {
    const { service, sent, remove } = setup([
      { id: '1', role: 'USER', content: 'question' },
      { id: '2', role: 'ASSISTANT', content: 'answer' },
    ]);
    await service.regenerateMessage('w', 'c', 'u', '2', jest.fn());
    expect(sent[0]!.messages.slice(1).map((m) => m.content)).toEqual(['question']);
    expect(remove).toHaveBeenCalledWith({ where: { id: '2' } });
  });
});

it('reads citations from an answer, including Bangla digits', () => {
  expect([...citedNumbers('Late [2], [4, 5]. দেরি [১২]. Not [x] or 7.')]).toEqual([2, 4, 5, 12]);
});
