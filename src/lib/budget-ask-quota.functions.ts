import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { askDailyLimit } from "@/lib/plotline-limits";

export type BudgetAskQuota = {
  limit: number;
  used: number;
  remaining: number;
};

export async function consumeBudgetAskQuota(
  userId: string,
): Promise<{ ok: true; used: number; usageDate: string } | { ok: false; error: string }> {
  const limit = askDailyLimit();
  const sql = await getSql();
  // One statement inserts the day's row or increments it only while under the cap.
  // The primary key serializes concurrent Asks, so both cannot pass the limit.
  const rows = await sql<{ count: number; usage_date: string }>`
    insert into budget_ask_usage (user_id, usage_date, count)
    values (${userId}, current_date, 1)
    on conflict (user_id, usage_date)
    do update set count = budget_ask_usage.count + 1
    where budget_ask_usage.count < ${limit}
    returning count, usage_date::text as usage_date
  `;
  const used = rows[0]?.count;
  const usageDate = rows[0]?.usage_date;
  if (used == null || usageDate == null) {
    return {
      ok: false,
      error: `You have used all ${limit} budget suggestions for today. Come back tomorrow or upgrade when Pro is available.`,
    };
  }
  return { ok: true, used, usageDate };
}

export async function releaseBudgetAskQuota(userId: string, usageDate: string): Promise<void> {
  const sql = await getSql();
  // One decrement. Do not match the consume snapshot: a later Ask changes
  // count, and that compare skips the refund.
  const decremented = await sql<{ count: number }>`
    update budget_ask_usage
    set count = count - 1
    where user_id = ${userId}
      and usage_date = ${usageDate}
      and count > 1
    returning count
  `;
  if (decremented.length > 0) return;
  await sql`
    delete from budget_ask_usage
    where user_id = ${userId}
      and usage_date = ${usageDate}
      and count = 1
  `;
}
export const getBudgetAskQuota = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<BudgetAskQuota> => {
    const limit = askDailyLimit();
    const sql = await getSql();
    const rows = await sql<{ count: number }>`
      select count from budget_ask_usage
      where user_id = ${context.userId} and usage_date = current_date
    `;
    const used = rows[0]?.count ?? 0;
    return {
      limit,
      used,
      remaining: Math.max(0, limit - used),
    };
  });