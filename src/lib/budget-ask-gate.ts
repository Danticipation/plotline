/**
 * Budget Ask (xAI) is a Pro feature. Until Stripe/tiers ship, only dev can open the gate via env.
 */
export function budgetAskEnabledForUser(_userId: string): boolean {
  return process.env.BUDGET_ASK_ENABLED === "true";
}

export const BUDGET_ASK_GATE_MESSAGE = "AI yard design is a Pro feature and is not on your plan yet.";