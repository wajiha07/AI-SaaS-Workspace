import { mentionedNames, splitMentions } from '@ai-workspace/shared';

describe('splitMentions', () => {
  it('prefers the longest name and keeps the text intact', () => {
    const text = 'Hi @Ann Lee, @ann (@Bo).';
    const parts = splitMentions(text, ['Ann', 'Ann Lee', 'Bo']);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    expect(parts.flatMap((p) => p.name ?? [])).toEqual(['Ann Lee', 'Ann', 'Bo']);
  });

  it('ignores email addresses and longer words', () => {
    expect(mentionedNames('mail x@Bo.com, @Bob, @বর্ষার', ['Bo', 'বর্ষা'])).toEqual(new Set());
  });

  it('copes with special characters in names', () => {
    expect(mentionedNames('@A.J. (Al) hi', ['A.J. (Al)', '  '])).toEqual(new Set(['a.j. (al)']));
    expect(splitMentions('', ['A'])).toEqual([]);
  });
});
