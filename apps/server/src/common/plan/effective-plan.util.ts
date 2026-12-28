import type { PlanTier } from '@ai-workspace/shared';

/** An admin override wins over the Stripe subscription. */
export function effectivePlan(workspace: {
  planOverride?: PlanTier | null;
  subscription?: { plan: PlanTier } | null;
}): PlanTier {
  return workspace.planOverride ?? workspace.subscription?.plan ?? 'FREE';
}
