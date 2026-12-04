/**
 * Budget Ask (xAI) is a Pro feature. Until Stripe/tiers ship, only dev can open the gate via env.
 */
export function budgetAskEnabledForUser(_userId: string): boolean {
  return process.env.BUDGET_ASK_ENABLED === "true";
}

export const BUDGET_ASK_GATE_MESSAGE = "Budget suggestions are not on your plan yet.";