import { chunkText, excerptAround, extractKeywords, scoreTexts, searchTerms, selectChunks } from './text-rank.util';

const best = (texts: string[], question: string) => {
  const scores = scoreTexts(texts, searchTerms(question));
  return Math.max(...scores) > 0 ? texts[scores.indexOf(Math.max(...scores))] : null;
};

describe('text ranking', () => {
  it('finds English and Bangla words whatever their ending', () => {
    const texts = ['The office has a garden.', 'Key risk: the vendor may be late.', 'প্রজেক্টের ডেডলাইন ১৫ জানুয়ারি।'];
    expect(best(texts, 'What are the risks?')).toBe(texts[1]);
    expect(best(texts, 'আমাদের ডেডলাইনের তারিখ কবে?')).toBe(texts[2]);
    expect(best(texts, 'What is the salary?')).toBeNull();
  });

  it('matches short words only in full', () => {
    expect(best(['We said it again.'], 'AI')).toBeNull();
    expect(best(['Our AI plan.'], 'AI')).toBe('Our AI plan.');
  });

  it('treats both ways of typing য় as the same letter', () => {
    expect(best(['\u09B8\u09AE\u09DF\u09B8\u09C2\u099A\u09BF'], '\u09B8\u09AE\u09AF\u09BC\u09B8\u09C2\u099A\u09BF')).not.toBeNull();
  });

  it('picks Bangla and English keywords, without common words', () => {
    expect(extractKeywords('about budget budget বাজেট বাজেট বাজেট')).toEqual(['বাজেট', 'budget']);
  });
});

it('shows the part of a text that matched', () => {
  const text = `${'filler words '.repeat(80)}the refund takes ten days ${'more filler '.repeat(80)}`;
  const excerpt = excerptAround(text, searchTerms('How long do refunds take?'));
  expect(excerpt).toMatch(/^….*refund takes ten days.*…$/);
  expect(excerpt.length).toBeLessThanOrEqual(242);
  expect(excerptAround('Short  text', ['nothing'])).toBe('Short text');
});

describe('chunkText', () => {
  it('keeps every word, without cutting any', () => {
    const source = Array.from({ length: 2000 }, (_, i) => `word${i}`);
    const chunks = chunkText(source.join(' '));
    expect(chunks.every((c) => c.length <= 1200)).toBe(true);
    expect([...new Set(chunks.flatMap((c) => c.split(' ')))]).toEqual(source);
  });

  it('handles empty text and text without spaces', () => {
    expect(chunkText('  ')).toEqual([]);
    expect(chunkText('x'.repeat(3000)).join('')).toHaveLength(3000);
  });
});

describe('selectChunks', () => {
  const chunks = Array.from({ length: 50 }, (_, i) => ({ i, content: `${i === 40 ? 'refund ' : ''}${'filler '.repeat(140)}` }));

  it('includes the matching part and the opening, within the budget', () => {
    const { selected, cited } = selectChunks(chunks, 'What is the refund policy?', 5000);
    expect(selected.map((c) => c.i)).toEqual(expect.arrayContaining([0, 40]));
    expect(selected.reduce((n, c) => n + c.content.length, 0)).toBeLessThanOrEqual(5000);
    expect(cited.map((c) => c.i)).toEqual([40]);
  });

  it('samples the whole document when nothing matches', () => {
    const { selected, cited } = selectChunks(chunks, 'এটা কী নিয়ে?', 10_000);
    expect(selected.at(-1)!.i).toBeGreaterThan(35);
    expect(cited).toEqual([]);
  });

  it('sends a short document whole', () => {
    expect(selectChunks(chunks.slice(0, 3), 'refund', 14_000).selected).toHaveLength(3);
  });
});
