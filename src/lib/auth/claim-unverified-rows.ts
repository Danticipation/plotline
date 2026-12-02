import { getSql } from "../db";

/** Moves Plotline rows from a parked password stub onto the new provider user. */
export async function reassignPlotlineUserRows(
  fromUserId: string,
  toUserId: string,
): Promise<void> {
  const sql = await getSql();
  await sql`update lots set user_id = ${toUserId} where user_id = ${fromUserId}`;
  await sql`update lot_shares set user_id = ${toUserId} where user_id = ${fromUserId}`;
  await sql`
    insert into ask_usage (user_id, usage_date, count)
    select ${toUserId}, usage_date, count from ask_usage where user_id = ${fromUserId}
    on conflict (user_id, usage_date)
    do update set count = ask_usage.count + excluded.count
  `;
  await sql`delete from ask_usage where user_id = ${fromUserId}`;
  await sql`
    insert into budget_ask_usage (user_id, usage_date, count)
    select ${toUserId}, usage_date, count from budget_ask_usage where user_id = ${fromUserId}
    on conflict (user_id, usage_date)
    do update set count = budget_ask_usage.count + excluded.count
  `;
  await sql`delete from budget_ask_usage where user_id = ${fromUserId}`;
}
