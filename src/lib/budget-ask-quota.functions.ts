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
): Promise<{ ok: true; used: number } | { ok: false; error: string }> {
  const limit = askDailyLimit();
  const sql = await getSql();
  const rows = await sql<{ count: number }>`
    select count from budget_ask_usage
    where user_id = ${userId} and usage_date = current_date
  `;
  const used = rows[0]?.count ?? 0;
  if (used >= limit) {
    return {
      ok: false,
      error: `You have used all ${limit} budget suggestions for today. Come back tomorrow or upgrade when Pro is available.`,
    };
  }
  const next = used + 1;
  await sql`
    insert into budget_ask_usage (user_id, usage_date, count)
    values (${userId}, current_date, ${next})
    on conflict (user_id, usage_date)
    do update set count = ${next}
  `;
  return { ok: true, used: next };
}

export async function releaseBudgetAskQuota(userId: string): Promise<void> {
  const sql = await getSql();
  const rows = await sql<{ count: number }>`
    select count from budget_ask_usage
    where user_id = ${userId} and usage_date = current_date
  `;
  const used = rows[0]?.count ?? 0;
  if (used <= 0) return;
  const next = used - 1;
  if (next <= 0) {
    await sql`
      delete from budget_ask_usage
      where user_id = ${userId} and usage_date = current_date
    `;
    return;
  }
  await sql`
    update budget_ask_usage
    set count = ${next}
    where user_id = ${userId} and usage_date = current_date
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