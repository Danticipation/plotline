import { z } from "zod";
import { getPlace } from "@/lib/climate";
import { getPlant } from "@/lib/plants";

const sunSchema = z.enum(["full", "part", "shade"]);
const soilSchema = z.enum(["loam", "clay", "sand", "unknown"]);
const spotKindSchema = z
  .enum(["bed", "lawn", "patio", "path", "water", "driveway", "gravel", "house", "shop", "shed", "structure"])
  .transform((kind) => (kind === "structure" ? "house" : kind));
const unitSchema = z.enum(["ft", "m"]);

const spotSchema = z.object({
  id: z.string().min(1).max(48),
  kind: spotKindSchema,
  name: z.string().max(40),
  x: z.number().min(-50).max(600),
  y: z.number().min(-50).max(600),
  w: z.number().min(0).max(600),
  h: z.number().min(0).max(600),
  sun: sunSchema,
  heightFt: z.number().min(3).max(60).optional(),
});

const placedSchema = z.object({
  id: z.string().min(1).max(48),
  plantId: z.string().min(1).max(48),
  x: z.number().min(-20).max(600),
  y: z.number().min(-20).max(600),
});

export const lotSchema = z
  .object({
    name: z.string().max(80),
    widthFt: z.number().min(8).max(500),
    depthFt: z.number().min(8).max(500),
    northDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
    soil: soilSchema,
    placeId: z.string().min(1).max(64),
    zoneOverride: z.string().max(4).nullable(),
    spots: z.array(spotSchema).max(24),
    placed: z.array(placedSchema).max(60),
    budgetTotalUsd: z.number().min(0).max(50_000_000).nullable().optional().default(null),
    budgetPlantsUsd: z.number().min(0).max(50_000_000).nullable().optional(),
    budgetHardscapeUsd: z.number().min(0).max(50_000_000).nullable().optional(),
    budgetIncludesInstall: z.boolean().optional().default(false),
  })
  .superRefine((lot, ctx) => {
    if (!getPlace(lot.placeId)) {
      ctx.addIssue({ code: "custom", message: "Unknown place" });
    }
  })
  .transform((lot) => ({
    ...lot,
    placed: lot.placed.filter((placed) => getPlant(placed.plantId)),
  }));

export const lotPayloadSchema = z.object({
  lot: lotSchema,
  unit: unitSchema,
  configured: z.boolean(),
});

export type LotPayload = z.infer<typeof lotPayloadSchema>;