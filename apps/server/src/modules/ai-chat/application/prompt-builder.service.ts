import { Injectable } from '@nestjs/common';
import type { AiChatMessage } from '../domain/ai-provider.port';

const DEFAULT_SYSTEM = `You are AI Workspace Pro — a concise, professional assistant for teams.
Prefer clear structure, actionable next steps, and honest uncertainty.
Avoid filler and purple marketing tone. Match the user's language.`;

const HISTORY_LIMIT = 40;

@Injectable()
export class PromptBuilderService {
  build(opts: {
    systemPrompt?: string | null;
    workspaceInstructions?: string | null;
    history: Array<{ role: string; content: string }>;
    userContent: string;
  }): AiChatMessage[] {
    const base = (opts.systemPrompt?.trim() || DEFAULT_SYSTEM).slice(0, 4000);
    const memory = opts.workspaceInstructions?.trim();
    const system = memory
      ? `${base}\n\nWorkspace memory (always follow):\n${memory.slice(0, 4000)}`
      : base;

    const history = opts.history
      .filter((m) => m.role === 'USER' || m.role === 'ASSISTANT' || m.role === 'SYSTEM')
      .slice(-HISTORY_LIMIT)
      .map((m) => ({
        role: mapRole(m.role),
        content: m.content,
      }))
      .filter((m) => m.content.trim().length > 0);

    return [
      { role: 'system', content: system },
      ...history,
      { role: 'user', content: opts.userContent },
    ];
  }

  toolPrompt(mode: 'summary' | 'email' | 'blog' | 'code', input: string): AiChatMessage[] {
    const instructions: Record<typeof mode, string> = {
      summary: 'Summarize the following text for a busy professional. Use bullets for key points.',
      email: 'Draft a clear, polite professional email from the notes below. Include subject line.',
      blog: 'Write a short blog draft (600–900 words) with a headline and section headings.',
      code: 'Act as a senior engineer. Answer with correct code, brief explanation, and edge cases.',
    };

    return [
      { role: 'system', content: DEFAULT_SYSTEM },
      { role: 'user', content: `${instructions[mode]}\n\n---\n${input}` },
    ];
  }
}

function mapRole(role: string): AiChatMessage['role'] {
  if (role === 'ASSISTANT' || role === 'assistant') return 'assistant';
  if (role === 'SYSTEM' || role === 'system') return 'system';
  return 'user';
}
