import { Injectable } from '@nestjs/common';
import type {
  AiCompleteResult,
  AiStreamChunk,
  AiStreamOptions,
  IAiProvider,
} from '../domain/ai-provider.port';

/**
 * Local mock provider when OPENAI_API_KEY is unset.
 * Streams a deterministic reply so UI/SSE can be developed offline.
 */
@Injectable()
export class MockAiAdapter implements IAiProvider {
  readonly name = 'mock';

  async *streamChat(options: AiStreamOptions): AsyncGenerator<AiStreamChunk> {
    const lastUser = [...options.messages].reverse().find((m) => m.role === 'user');
    const reply = buildMockReply(lastUser?.content ?? '');
    const words = reply.split(/(\s+)/).filter(Boolean);

    for (const word of words) {
      if (options.signal?.aborted) {
        yield {
          type: 'done',
          finishReason: 'cancelled',
          usage: estimate(options, reply.slice(0, reply.indexOf(word))),
          model: 'mock-gpt',
        };
        return;
      }
      yield { type: 'delta', content: word, model: 'mock-gpt' };
      await sleep(18);
    }

    yield {
      type: 'done',
      finishReason: 'stop',
      usage: estimate(options, reply),
      model: 'mock-gpt',
    };
  }

  async completeChat(options: AiStreamOptions): Promise<AiCompleteResult> {
    const lastUser = [...options.messages].reverse().find((m) => m.role === 'user');
    const content = buildMockReply(lastUser?.content ?? '');
    return {
      content,
      finishReason: 'stop',
      model: 'mock-gpt',
      usage: estimate(options, content),
    };
  }
}

function buildMockReply(userContent: string): string {
  const preview = userContent.trim().slice(0, 120) || 'your request';
  return [
    `Here's a draft response based on: “${preview}”.`,
    '',
    '• Clarify the goal in one sentence',
    '• List 2–3 concrete next steps',
    '• Call out risks or open questions',
    '',
    '(Local mock AI — OpenAI unavailable: add credits or fix API key for live replies.)',
  ].join('\n');
}

function estimate(options: AiStreamOptions, completion: string) {
  const prompt = options.messages.map((m) => m.content).join(' ');
  const promptTokens = Math.ceil(prompt.length / 4);
  const completionTokens = Math.ceil(completion.length / 4);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
