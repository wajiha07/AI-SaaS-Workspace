import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AiCompleteResult,
  AiStreamChunk,
  AiStreamOptions,
  IAiProvider,
} from '../domain/ai-provider.port';
import { parseOpenAiHttpError } from './openai-errors';

/**
 * OpenAI Chat Completions via fetch (streaming + non-streaming).
 * No SDK dependency — keeps the server lean and works behind corporate proxies.
 */
@Injectable()
export class OpenAiAdapter implements IAiProvider, OnModuleInit {
  readonly name = 'openai';
  private readonly logger = new Logger(OpenAiAdapter.name);

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const key = this.apiKey;
    this.logger.log(
      key
        ? `OpenAI configured (key …${key.slice(-4)}, model=${this.defaultModel})`
        : 'OpenAI NOT configured — chat will use mock until OPENAI_API_KEY is loaded',
    );
  }

  /** Read lazily so env loaded via ConfigModule is always current. */
  private get apiKey(): string | undefined {
    const raw =
      this.config.get<string>('openai.apiKey') ||
      process.env.OPENAI_API_KEY ||
      '';
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private get defaultModel(): string {
    return (
      this.config.get<string>('openai.model') ||
      process.env.OPENAI_MODEL ||
      'gpt-4o'
    );
  }

  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  async *streamChat(options: AiStreamOptions): AsyncGenerator<AiStreamChunk> {
    const apiKey = this.apiKey;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const model = options.model ?? this.defaultModel;
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: options.messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 2048,
        stream: true,
        stream_options: { include_usage: true },
      }),
      signal: options.signal,
    });

    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      this.logger.error(`OpenAI stream error ${res.status}: ${text}`);
      throw parseOpenAiHttpError(res.status, text);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let usage: AiStreamChunk['usage'];
    let finishReason: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;

        try {
          const json = JSON.parse(payload) as {
            choices?: Array<{
              delta?: { content?: string };
              finish_reason?: string | null;
            }>;
            usage?: {
              prompt_tokens?: number;
              completion_tokens?: number;
              total_tokens?: number;
            };
          };

          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            yield { type: 'delta', content: delta, model };
          }

          if (json.choices?.[0]?.finish_reason) {
            finishReason = json.choices[0].finish_reason;
          }

          if (json.usage) {
            usage = {
              promptTokens: json.usage.prompt_tokens ?? 0,
              completionTokens: json.usage.completion_tokens ?? 0,
              totalTokens: json.usage.total_tokens ?? 0,
            };
          }
        } catch {
          // ignore malformed SSE fragments
        }
      }
    }

    yield {
      type: 'done',
      finishReason,
      usage: usage ?? estimateUsage(options.messages.map((m) => m.content).join(''), ''),
      model,
    };
  }

  async completeChat(options: AiStreamOptions): Promise<AiCompleteResult> {
    const apiKey = this.apiKey;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const model = options.model ?? this.defaultModel;
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: options.messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 2048,
        stream: false,
      }),
      signal: options.signal,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      this.logger.error(`OpenAI complete error ${res.status}: ${text}`);
      throw parseOpenAiHttpError(res.status, text);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string | null }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
      model?: string;
    };

    const content = json.choices?.[0]?.message?.content ?? '';
    return {
      content,
      finishReason: json.choices?.[0]?.finish_reason ?? null,
      model: json.model ?? model,
      usage: {
        promptTokens: json.usage?.prompt_tokens ?? 0,
        completionTokens: json.usage?.completion_tokens ?? 0,
        totalTokens: json.usage?.total_tokens ?? 0,
      },
    };
  }
}

function estimateUsage(prompt: string, completion: string) {
  const promptTokens = Math.ceil(prompt.length / 4);
  const completionTokens = Math.ceil(completion.length / 4);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
}
