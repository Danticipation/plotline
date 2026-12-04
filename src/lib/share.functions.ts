import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { lotPayloadSchema } from "@/lib/lot-schema";

const tokenSchema = z.object({
  token: z.string().min(16).max(64),
});

const lotIdSchema = z.object({
  lotId: z.string().min(8).max(64),
});

export type SharedLot = {
  name: string;
  payload: z.infer<typeof lotPayloadSchema>;
};

export const getSharedLot = createServerFn({ method: "GET" })
  .validator((data: unknown) => tokenSchema.parse(data))
  .handler(async ({ data }): Promise<SharedLot | null> => {
    const sql = await getSql();
    const rows = await sql<{ name: string; payload: unknown; expires_at: string | null }>`
      select name, payload, expires_at::text as expires_at
      from lot_shares
      where token = ${data.token}
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;
    return {
      name: row.name,
      payload: lotPayloadSchema.parse(row.payload),
    };
  });

export const createShare = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: unknown) => lotIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ token: string }> => {
    const sql = await getSql();
    const lots = await sql<{ name: string; payload: unknown }>`
      select name, payload
      from lots
      where id = ${data.lotId} and user_id = ${context.userId}
      limit 1
    `;
    const lot = lots[0];
    if (!lot) throw new Error("Lot not found");
    const payload = lotPayloadSchema.parse(lot.payload);
    const payloadJson = JSON.stringify(payload);
    const existing = await sql<{ token: string }>`
      select token from lot_shares where lot_id = ${data.lotId} and user_id = ${context.userId} limit 1
    `;
    if (existing[0]) {
      await sql`
        update lot_shares
        set name = ${lot.name}, payload = ${payloadJson}::jsonb
        where token = ${existing[0].token}
      `;
      return { token: existing[0].token };
    }
    const token = crypto.randomUUID().replace(/-/g, "");
    await sql`
      insert into lot_shares (token, user_id, lot_id, name, payload)
      values (${token}, ${context.userId}, ${data.lotId}, ${lot.name}, ${payloadJson}::jsonb)
    `;
    return { token };
  });

export const revokeShare = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: unknown) => lotIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const sql = await getSql();
    await sql`
      delete from lot_shares
      where lot_id = ${data.lotId} and user_id = ${context.userId}
    `;
    return { ok: true };
  });