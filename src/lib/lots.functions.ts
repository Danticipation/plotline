import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { duplicateLotName } from "@/lib/lot-copy";
import { lotPayloadSchema } from "@/lib/lot-schema";
import { FREE_LOT_LIMIT } from "@/lib/plotline-limits";

export type LotSummary = {
  id: string;
  name: string;
  updatedAt: string;
};

export type LotRecord = LotSummary & {
  payload: z.infer<typeof lotPayloadSchema>;
};

const lotIdSchema = z.object({
  id: z.string().min(8).max(64),
});

const upsertInputSchema = z.object({
  id: z.string().min(8).max(64).optional(),
  payload: lotPayloadSchema,
});

export const listLots = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<LotSummary[]> => {
    const sql = await getSql();
    const rows = await sql<{ id: string; name: string; updated_at: string }>`
      select id, name, updated_at::text as updated_at
      from lots
      where user_id = ${context.userId}
      order by updated_at desc
    `;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      updatedAt: row.updated_at,
    }));
  });

export const getLot = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((data: unknown) => lotIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<LotRecord | null> => {
    const sql = await getSql();
    const rows = await sql<{ id: string; name: string; updated_at: string; payload: unknown }>`
      select id, name, updated_at::text as updated_at, payload
      from lots
      where id = ${data.id} and user_id = ${context.userId}
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    const payload = lotPayloadSchema.parse(row.payload);
    return {
      id: row.id,
      name: row.name,
      updatedAt: row.updated_at,
      payload,
    };
  });

export const upsertLot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: unknown) => upsertInputSchema.parse(data))
  .handler(async ({ data, context }): Promise<LotRecord> => {
    const sql = await getSql();
    const name = data.payload.lot.name.trim() || "Back lot";
    const payloadJson = JSON.stringify(data.payload);

    if (data.id) {
      const updated = await sql<{ id: string; name: string; updated_at: string; payload: unknown }>`
        update lots
        set name = ${name},
            payload = ${payloadJson}::jsonb,
            updated_at = now()
        where id = ${data.id} and user_id = ${context.userId}
        returning id, name, updated_at::text as updated_at, payload
      `;
      const row = updated[0];
      if (!row) {
        throw new Error("Lot not found");
      }
      return {
        id: row.id,
        name: row.name,
        updatedAt: row.updated_at,
        payload: lotPayloadSchema.parse(row.payload),
      };
    }

    const existing = await sql<{ count: number }>`
      select count(*)::int as count from lots where user_id = ${context.userId}
    `;
    const count = existing[0]?.count ?? 0;
    if (count >= FREE_LOT_LIMIT) {
      throw new Error(`Free accounts can save up to ${FREE_LOT_LIMIT} lots.`);
    }

    const id = crypto.randomUUID();
    const inserted = await sql<{ id: string; name: string; updated_at: string; payload: unknown }>`
      insert into lots (id, user_id, name, payload)
      values (${id}, ${context.userId}, ${name}, ${payloadJson}::jsonb)
      returning id, name, updated_at::text as updated_at, payload
    `;
    const row = inserted[0];
    if (!row) throw new Error("Could not save lot");
    return {
      id: row.id,
      name: row.name,
      updatedAt: row.updated_at,
      payload: lotPayloadSchema.parse(row.payload),
    };
  });

export const duplicateLot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: unknown) => lotIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<LotRecord> => {
    const sql = await getSql();
    const rows = await sql<{ id: string; name: string; updated_at: string; payload: unknown }>`
      select id, name, updated_at::text as updated_at, payload
      from lots
      where id = ${data.id} and user_id = ${context.userId}
      limit 1
    `;
    const row = rows[0];
    if (!row) throw new Error("Lot not found");
    const payload = lotPayloadSchema.parse(row.payload);
    const countRows = await sql<{ count: number }>`
      select count(*)::int as count from lots where user_id = ${context.userId}
    `;
    const count = countRows[0]?.count ?? 0;
    if (count >= FREE_LOT_LIMIT) {
      throw new Error(`Free accounts can save up to ${FREE_LOT_LIMIT} lots.`);
    }
    const id = crypto.randomUUID();
    const name = duplicateLotName(payload.lot.name);
    const copyPayload = { ...payload, lot: { ...payload.lot, name } };
    const payloadJson = JSON.stringify(copyPayload);
    const inserted = await sql<{ id: string; name: string; updated_at: string; payload: unknown }>`
      insert into lots (id, user_id, name, payload)
      values (${id}, ${context.userId}, ${name}, ${payloadJson}::jsonb)
      returning id, name, updated_at::text as updated_at, payload
    `;
    const insertedRow = inserted[0];
    if (!insertedRow) throw new Error("Could not save lot");
    return {
      id: insertedRow.id,
      name: insertedRow.name,
      updatedAt: insertedRow.updated_at,
      payload: lotPayloadSchema.parse(insertedRow.payload),
    };
  });

export const deleteLot = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: unknown) => lotIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const sql = await getSql();
    const removed = await sql<{ id: string }>`
      delete from lots
      where id = ${data.id} and user_id = ${context.userId}
      returning id
    `;
    if (!removed[0]) {
      throw new Error("Lot not found");
    }
    return { ok: true };
  });