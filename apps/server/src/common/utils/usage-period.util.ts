/** Start of the current billing month (UTC). */
export function currentPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Tokens used this month. The stored counter is only reset on the next write,
 * so a counter from an earlier period reads as zero.
 */
export function tokensUsedThisPeriod(
  workspace: { aiTokensUsedMonth: bigint; usagePeriodStart: Date },
  now = new Date(),
): bigint {
  return workspace.usagePeriodStart < currentPeriodStart(now) ? 0n : workspace.aiTokensUsedMonth;
}
