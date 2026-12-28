/** Classify OpenAI / LLM provider failures for friendly UX + mock fallback. */

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly code: 'billing' | 'rate_limit' | 'auth' | 'upstream',
    readonly status?: number,
    readonly raw?: string,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

export function isRecoverableWithMock(err: unknown): boolean {
  if (err instanceof AiProviderError) {
    return err.code === 'billing' || err.code === 'rate_limit';
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /no credits|insufficient_quota|insufficient|billing|429|rate.?limit/i.test(msg);
}

export function parseOpenAiHttpError(status: number, body: string): AiProviderError {
  const lower = body.toLowerCase();

  if (
    status === 429 &&
    (lower.includes('insufficient') ||
      lower.includes('no credits') ||
      lower.includes('billing') ||
      lower.includes('quota'))
  ) {
    return new AiProviderError(
      'OpenAI is out of credits. Add billing at platform.openai.com, or continue with local mock replies.',
      'billing',
      status,
      body,
    );
  }

  if (status === 429) {
    return new AiProviderError(
      'OpenAI rate limit hit. Retrying with local mock for now.',
      'rate_limit',
      status,
      body,
    );
  }

  if (status === 401 || status === 403) {
    return new AiProviderError(
      'OpenAI API key is invalid or unauthorized. Check OPENAI_API_KEY.',
      'auth',
      status,
      body,
    );
  }

  let detail = body.slice(0, 200);
  try {
    const json = JSON.parse(body) as { error?: { message?: string } };
    if (json.error?.message) detail = json.error.message;
  } catch {
    /* keep raw */
  }

  return new AiProviderError(`OpenAI request failed (${status}): ${detail}`, 'upstream', status, body);
}
