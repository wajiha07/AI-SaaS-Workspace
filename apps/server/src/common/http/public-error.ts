/** Safe message for clients. Production 500s never include internal exception text. */
export function publicErrorDetail(
  status: number,
  detail: string | string[] | undefined,
  nodeEnv = process.env.NODE_ENV,
): string {
  if (status >= 500 && nodeEnv === 'production') return 'Something went wrong';
  const text = Array.isArray(detail) ? detail.join(', ') : detail;
  return text && text.trim() ? text : 'Internal server error';
}
