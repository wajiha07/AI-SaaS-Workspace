import { isRecoverableWithMock, parseOpenAiHttpError } from './openai-errors';

describe('parseOpenAiHttpError', () => {
  it('treats an empty credit balance as recoverable', () => {
    const err = parseOpenAiHttpError(429, '{"error":{"message":"You have no credits remaining"}}');
    expect(err.code).toBe('billing');
    expect(isRecoverableWithMock(err)).toBe(true);
  });

  it('treats rate limits as recoverable', () => {
    const err = parseOpenAiHttpError(429, '{"error":{"message":"Rate limit reached"}}');
    expect(err.code).toBe('rate_limit');
    expect(isRecoverableWithMock(err)).toBe(true);
  });

  it('does not fall back when the key is rejected', () => {
    const err = parseOpenAiHttpError(401, '{"error":{"message":"Incorrect API key"}}');
    expect(err.code).toBe('auth');
    expect(isRecoverableWithMock(err)).toBe(false);
  });
});
