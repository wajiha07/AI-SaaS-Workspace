import { currentPeriodStart, tokensUsedThisPeriod } from './usage-period.util';

describe('usage period', () => {
  const now = new Date('2026-12-28T10:00:00Z');

  it('starts on the first of the month in UTC', () => {
    expect(currentPeriodStart(now).toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('counts tokens from the current month', () => {
    const usagePeriodStart = new Date('2026-12-01T00:00:00Z');
    expect(tokensUsedThisPeriod({ aiTokensUsedMonth: 900n, usagePeriodStart }, now)).toBe(900n);
  });

  it('ignores a counter left over from an earlier month', () => {
    const usagePeriodStart = new Date('2026-11-30T23:59:59Z');
    expect(tokensUsedThisPeriod({ aiTokensUsedMonth: 900n, usagePeriodStart }, now)).toBe(0n);
  });
});
