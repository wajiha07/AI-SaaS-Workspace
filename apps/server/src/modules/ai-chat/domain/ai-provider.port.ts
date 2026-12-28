/** Port for LLM providers — OpenAI first, Anthropic/Azure later. */

export type AiChatRole = 'system' | 'user' | 'assistant';

export interface AiChatMessage {
  role: AiChatRole;
  content: string;
}

export interface AiUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AiStreamChunk {
  type: 'delta' | 'done';
  content?: string;
  finishReason?: string | null;
  usage?: AiUsage;
  model?: string;
}

export interface AiCompleteResult {
  content: string;
  finishReason: string | null;
  usage: AiUsage;
  model: string;
}

export interface AiStreamOptions {
  messages: AiChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface IAiProvider {
  readonly name: string;
  streamChat(options: AiStreamOptions): AsyncGenerator<AiStreamChunk>;
  completeChat(options: AiStreamOptions): Promise<AiCompleteResult>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');
