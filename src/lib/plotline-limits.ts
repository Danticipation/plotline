/** Free tier: max saved lots per account (enforced in app code). */
export const FREE_LOT_LIMIT = 1;

export function askDailyLimit(): number {
  const raw = process.env.ASK_DAILY_LIMIT;
  const parsed = raw ? Number(raw) : 3;
  if (!Number.isFinite(parsed) || parsed < 1) return 3;
  return Math.floor(parsed);
}