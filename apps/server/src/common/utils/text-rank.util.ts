/** `\p{M}` keeps vowel signs, without which Bangla words fall apart. */
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

const STOPWORDS = new Set(
  `a about after all also an and any are as at be been but by can could did do does for from had has have
  how i if in into is it its me my no not of on or our please should so tell than that the their them then
  there these they this those to us was we were what when where which who whom why will with would you your
  আমাদের আমার আমরা আমি আপনার আপনি আর আছে এই এবং এটা এটি এর ও ওই কখন কত কবে করা করে করতে কার কারা কি কিছু
  কী কে কেন কোথায় কোন কোনো জন্য জানাও তা তার তাদের থেকে দিয়ে না নিয়ে নেই পর বলো বা যে যা সব সে সেই হবে হয়
  হয়েছে হলো`
    .normalize('NFC')
    .split(/\s+/),
);

const BANGLA_ENDINGS = ['গুলোর', 'গুলোকে', 'গুলো', 'গুলি', 'দের', 'টির', 'টার', 'টি', 'টা', 'ের', 'কে', 'তে', 'র', 'ে'];

function words(text: string): string[] {
  return text.normalize('NFC').toLowerCase().match(WORD) ?? [];
}

/** Drops common endings, so "ডেডলাইনের" finds "ডেডলাইন" and "risks" finds "risk". */
function stem(word: string): string {
  if (/^[a-z]+$/.test(word)) {
    const longer = /^(.{4,})(?:ing|ed)$/.exec(word)?.[1];
    return longer ?? /^(.{2,}[^s])s$/.exec(word)?.[1] ?? word;
  }
  const ending = BANGLA_ENDINGS.find((e) => word.endsWith(e) && word.length - e.length >= 3);
  return ending ? word.slice(0, -ending.length) : word;
}

/** The words of a question worth looking for. */
export function searchTerms(question: string, max = 12): string[] {
  const terms = words(question)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map(stem);
  return [...new Set(terms)].slice(0, max);
}

function matches(word: string, term: string): boolean {
  if (word === term) return true;
  const minLength = /^[a-z0-9]+$/.test(term) ? 4 : 3;
  return term.length >= minLength && word.length - term.length <= 5 && word.startsWith(term);
}

/** Scores texts against search terms (BM25). Texts that match nothing score 0. */
export function scoreTexts(texts: string[], terms: string[]): number[] {
  if (texts.length === 0 || terms.length === 0) return texts.map(() => 0);
  const docs = texts.map(words);
  const average = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length || 1;
  const scores = docs.map(() => 0);

  for (const term of terms) {
    const counts = docs.map((doc) => doc.filter((word) => matches(word, term)).length);
    const found = counts.filter((count) => count > 0).length;
    if (found === 0) continue;
    const rarity = Math.log(1 + (docs.length - found + 0.5) / (found + 0.5));
    counts.forEach((count, i) => {
      const length = 0.25 + 0.75 * (docs[i]!.length / average);
      scores[i]! += (rarity * count * 2.2) / (count + 1.2 * length);
    });
  }
  return scores;
}

/** The part of a text around the search terms, on one line. */
export function excerptAround(text: string, terms: string[], max = 240): string {
  const flat = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const hits = [...flat.matchAll(WORD)].flatMap((found) => {
    const term = terms.find((t) => matches(found[0].toLowerCase(), t));
    return term ? [{ term, at: found.index }] : [];
  });

  // Start a little before the match with the most different terms after it.
  let start = 0;
  let most = 0;
  for (const { at } of hits) {
    const from = Math.max(0, at - 60);
    const near = new Set(hits.filter((h) => h.at >= from && h.at < from + max).map((h) => h.term)).size;
    if (near > most) {
      most = near;
      start = from === 0 ? 0 : flat.indexOf(' ', from) + 1;
    }
  }
  return `${start > 0 ? '…' : ''}${flat.slice(start, start + max).trim()}${start + max < flat.length ? '…' : ''}`;
}

/** Splits text into overlapping pieces, at a line or word break where there is one. */
export function chunkText(text: string, size = 1200, overlap = 150): string[] {
  const cleaned = text.normalize('NFC').replace(/\r\n/g, '\n').trim();
  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    let end = Math.min(start + size, cleaned.length);
    if (end < cleaned.length) {
      const tail = cleaned.slice(start + size / 2, end);
      const at = Math.max(tail.lastIndexOf('\n'), tail.lastIndexOf('. '), tail.lastIndexOf('। '));
      const cut = at >= 0 ? at : tail.lastIndexOf(' ');
      if (cut >= 0) end = start + size / 2 + cut + 1;
    }
    const chunk = cleaned.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= cleaned.length) break;
    const next = cleaned.indexOf(' ', end - overlap);
    start = next >= 0 && next < end ? next + 1 : end;
  }
  return chunks;
}

/**
 * Chooses the pieces of one document to show the AI, in reading order, within
 * `budget` characters. `cited` holds the best matches, best first.
 */
export function selectChunks<T extends { content: string }>(
  chunks: T[],
  question: string,
  budget: number,
): { selected: T[]; cited: T[] } {
  const scores = scoreTexts(chunks.map((c) => c.content), searchTerms(question));
  const ranked = chunks.map((_, i) => i).sort((a, b) => scores[b]! - scores[a]! || a - b);
  const matched = ranked.filter((i) => scores[i]! > 0);
  const cited = matched.slice(0, 3).map((i) => chunks[i]!);

  // The opening says what the document is. Even spacing covers questions that
  // share no words with it, such as "what is this about?".
  const step = Math.max(1, Math.ceil((chunks.length * 1200) / budget));
  const spread = chunks.map((_, i) => i).filter((i) => i % step === 0);
  const order = new Set([...matched.slice(0, 1), 0, ...matched, ...spread, ...ranked]);

  const picked: number[] = [];
  let used = 0;
  for (const i of order) {
    const length = chunks[i]?.content.length ?? Infinity;
    if (used + length > budget) continue;
    used += length;
    picked.push(i);
  }
  return { selected: picked.sort((a, b) => a - b).map((i) => chunks[i]!), cited };
}

export function extractKeywords(text: string, max = 12): string[] {
  const counts = new Map<string, number>();
  for (const word of words(text)) {
    if (word.length > 4 && /\p{L}/u.test(word) && !STOPWORDS.has(word)) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([word]) => word);
}
