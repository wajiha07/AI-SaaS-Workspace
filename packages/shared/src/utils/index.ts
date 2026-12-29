/** Sleep helper for retries / backoff */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Convert a name to a URL-safe kebab slug */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

/** Narrow unknown error to a message string */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Unknown error';
}

/** Build a stable TanStack Query key factory helper */
export function createQueryKeys<const T extends string>(scope: T) {
  return {
    all: [scope] as const,
    lists: () => [scope, 'list'] as const,
    list: (filters: Record<string, unknown>) => [scope, 'list', filters] as const,
    details: () => [scope, 'detail'] as const,
    detail: (id: string) => [scope, 'detail', id] as const,
  };
}

export type MentionPart = { text: string; name?: string };

/**
 * Splits text at each `@Name` that names one of `names`. Those parts have
 * `name` set, spelled as in `names`. The longest name wins, so "@Ann Lee" is
 * not read as "@Ann".
 */
export function splitMentions(text: string, names: readonly string[]): MentionPart[] {
  const known = [...new Set(names.filter((name) => name.trim()))].sort((a, b) => b.length - a.length);
  if (!text.includes('@') || known.length === 0) return text ? [{ text }] : [];

  const choices = known.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  // The character before "@" must not belong to a word, as it does in an email address.
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{M}\\p{N}_.])@(${choices})(?![\\p{L}\\p{M}\\p{N}_])`,
    'giu',
  );
  const parts: MentionPart[] = [];
  let end = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index + match[1]!.length;
    if (start > end) parts.push({ text: text.slice(end, start) });
    end = match.index + match[0].length;
    const written = match[2]!.toLowerCase();
    parts.push({
      text: text.slice(start, end),
      name: known.find((name) => name.toLowerCase() === written) ?? match[2]!,
    });
  }
  if (end < text.length) parts.push({ text: text.slice(end) });
  return parts;
}

/** Whether a text mentions each name, ignoring case. */
export function mentionedNames(text: string, names: readonly string[]): Set<string> {
  const found = splitMentions(text, names).flatMap((part) => (part.name ? [part.name.toLowerCase()] : []));
  return new Set(found);
}
