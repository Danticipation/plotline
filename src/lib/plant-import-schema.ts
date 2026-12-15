import { z } from "zod";
import { zoneRank } from "./climate.ts";
import { CLIMATE_TAG_IDS, expandClimateTags, type ClimateNoteMap } from "./plant-climate-tags.ts";
import type { PlantKind, Sun, Water } from "./types.ts";

/**
 * Relative `.ts` specifiers are for `node scripts/import-plants.mjs`.
 * Node requires the extension; the bundler accepts it. This module is the
 * catalog validator, not a client import.
 */

const PLANT_KINDS = [
  "tree",
  "evergreen",
  "shrub",
  "perennial",
  "grass",
  "ground",
  "edible",
] as const satisfies readonly PlantKind[];
type _KindsCovered = Exclude<PlantKind, (typeof PLANT_KINDS)[number]> extends never ? true : never;
const _kindsCovered: _KindsCovered = true;
void _kindsCovered;

const SUNS = ["full", "part", "shade"] as const satisfies readonly Sun[];
type _SunsCovered = Exclude<Sun, (typeof SUNS)[number]> extends never ? true : never;
const _sunsCovered: _SunsCovered = true;
void _sunsCovered;

const WATERS = ["low", "moderate", "high"] as const satisfies readonly Water[];
type _WatersCovered = Exclude<Water, (typeof WATERS)[number]> extends never ? true : never;
const _watersCovered: _WatersCovered = true;
void _watersCovered;

const USDA_ZONE = /^\d{1,2}[ab]$/i;
const KEBAB_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const climateNoteSchema = z.string().min(1).max(400);

/** Partial climate map. Unknown climate keys fail. Latin duplicates are allowed. */
export const climateNoteMapSchema = z
  .strictObject({
    marine: climateNoteSchema.optional(),
    arid: climateNoteSchema.optional(),
    mediterranean: climateNoteSchema.optional(),
    continental: climateNoteSchema.optional(),
    humid: climateNoteSchema.optional(),
    tropical: climateNoteSchema.optional(),
  })
  .optional();

export const plantImportRowSchema = z
  .strictObject({
    id: z.string().regex(KEBAB_ID, "Expected a kebab-case id").max(48),
    name: z.string().min(1).max(80),
    latin: z.string().min(1).max(160),
    kind: z.enum(PLANT_KINDS),
    zoneMin: z.string().regex(USDA_ZONE, "Expected a USDA zone like 8b"),
    zoneMax: z.string().regex(USDA_ZONE, "Expected a USDA zone like 8b"),
    sun: z.enum(SUNS),
    water: z.enum(WATERS),
    heightFt: z.number().positive().finite().max(400),
    spreadFt: z.number().positive().finite().max(400),
    note: z.string().min(1).max(400),
    avoid: climateNoteMapSchema,
    caution: climateNoteMapSchema,
    growthRate: z.enum(["slow", "moderate", "fast"]).optional(),
    growthCharacteristics: z.string().min(1).max(400).optional(),
    soilPreferences: z.array(z.enum(["clay", "loam", "sand", "rocky"])).max(4).optional(),
    soilDrainage: z.enum(["well-drained", "moderate", "poor", "any"]).optional(),
    droughtTolerance: z.enum(["low", "moderate", "high"]).optional(),
    leafHabit: z.enum(["evergreen", "deciduous", "semi-evergreen"]).optional(),
    bloomSeason: z.array(z.enum(["spring", "summer", "fall", "winter"])).max(4).optional(),
    flowerCharacteristics: z.string().min(1).max(400).optional(),
    foliageCharacteristics: z.string().min(1).max(400).optional(),
    fruitCharacteristics: z.string().min(1).max(400).optional(),
    pollinatorValue: z.enum(["low", "moderate", "high"]).optional(),
    wildlifeValue: z.enum(["low", "moderate", "high"]).optional(),
    toxicity: z
      .strictObject({
        humans: z.enum(["toxic", "non-toxic"]).optional(),
        dogs: z.enum(["toxic", "non-toxic"]).optional(),
        cats: z.enum(["toxic", "non-toxic"]).optional(),
        note: z.string().min(1).max(400).optional(),
      })
      .optional(),
    spacingFt: z.number().positive().finite().max(200).optional(),
    pruning: z.string().min(1).max(400).optional(),
    maintenance: z.string().min(1).max(400).optional(),
    seasonalMaintenance: z.string().min(1).max(800).optional(),
    regional: z
      .array(
        z.strictObject({
          region: z.string().min(1).max(80),
          nativeStatus: z.enum(["native", "non-native"]).optional(),
          invasiveStatus: z.enum(["invasive", "not-invasive"]).optional(),
          warning: z.string().min(1).max(400).optional(),
        }),
      )
      .max(20)
      .optional(),
    sources: z
      .array(
        z.strictObject({
          org: z.string().min(1).max(120),
          url: z.string().max(300).optional(),
          accessed: z.iso.date().optional(),
          facts: z.array(z.string().min(1).max(60)).max(40),
          geography: z.string().min(1).max(120).optional(),
          status: z.enum(["verified", "unverified", "conflicting"]),
        }),
      )
      .max(20)
      .optional(),
    tags: z
      .array(z.enum(CLIMATE_TAG_IDS))
      .max(CLIMATE_TAG_IDS.length)
      .superRefine((tags, ctx) => {
        const seen = new Set<string>();
        tags.forEach((tag, index) => {
          if (seen.has(tag)) {
            ctx.addIssue({
              code: "custom",
              path: [index],
              message: `Duplicate tag "${tag}"`,
            });
          }
          seen.add(tag);
        });
      })
      .optional(),
  })
  .superRefine((row, ctx) => {
    if (zoneRank(row.zoneMin) > zoneRank(row.zoneMax)) {
      ctx.addIssue({
        code: "custom",
        path: ["zoneMin"],
        message: `${row.id}: zoneMin ${row.zoneMin} is warmer than zoneMax ${row.zoneMax}`,
      });
    }
  });

export const plantCatalogSchema = z
  .strictObject({
    version: z.literal(1),
    updated: z.iso.datetime({ offset: true }).optional(),
    plants: z.array(plantImportRowSchema).max(2000),
  })
  .superRefine((catalog, ctx) => {
    const seen = new Map<string, number>();
    catalog.plants.forEach((plant, index) => {
      const first = seen.get(plant.id);
      if (first !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["plants", index, "id"],
          message: `Duplicate plant id "${plant.id}" (also at plants[${String(first)}])`,
        });
        return;
      }
      seen.set(plant.id, index);
    });
  });

export type PlantImportRow = z.infer<typeof plantImportRowSchema>;
export type PlantCatalogFile = z.infer<typeof plantCatalogSchema>;

export type CatalogPlant = {
  id: string;
  name: string;
  latin: string;
  kind: PlantImportRow["kind"];
  zoneMin: string;
  zoneMax: string;
  sun: PlantImportRow["sun"];
  water: PlantImportRow["water"];
  heightFt: number;
  spreadFt: number;
  note: string;
  avoid: ClimateNoteMap;
  caution: ClimateNoteMap;
  growthRate?: PlantImportRow["growthRate"];
  growthCharacteristics?: PlantImportRow["growthCharacteristics"];
  soilPreferences?: PlantImportRow["soilPreferences"];
  soilDrainage?: PlantImportRow["soilDrainage"];
  droughtTolerance?: PlantImportRow["droughtTolerance"];
  leafHabit?: PlantImportRow["leafHabit"];
  bloomSeason?: PlantImportRow["bloomSeason"];
  flowerCharacteristics?: PlantImportRow["flowerCharacteristics"];
  foliageCharacteristics?: PlantImportRow["foliageCharacteristics"];
  fruitCharacteristics?: PlantImportRow["fruitCharacteristics"];
  pollinatorValue?: PlantImportRow["pollinatorValue"];
  wildlifeValue?: PlantImportRow["wildlifeValue"];
  toxicity?: PlantImportRow["toxicity"];
  spacingFt?: PlantImportRow["spacingFt"];
  pruning?: PlantImportRow["pruning"];
  maintenance?: PlantImportRow["maintenance"];
  seasonalMaintenance?: PlantImportRow["seasonalMaintenance"];
  regional?: PlantImportRow["regional"];
  sources?: PlantImportRow["sources"];
};

/** Drop tags and merge climate-tag copy. Explicit avoid/caution wins. */
export function toCatalogPlant(row: PlantImportRow): CatalogPlant {
  const notes = expandClimateTags(row.tags, row.avoid, row.caution);
  return {
    id: row.id,
    name: row.name,
    latin: row.latin,
    kind: row.kind,
    zoneMin: row.zoneMin,
    zoneMax: row.zoneMax,
    sun: row.sun,
    water: row.water,
    heightFt: row.heightFt,
    spreadFt: row.spreadFt,
    note: row.note,
    avoid: notes.avoid,
    caution: notes.caution,
    growthRate: row.growthRate,
    growthCharacteristics: row.growthCharacteristics,
    soilPreferences: row.soilPreferences,
    soilDrainage: row.soilDrainage,
    droughtTolerance: row.droughtTolerance,
    leafHabit: row.leafHabit,
    bloomSeason: row.bloomSeason,
    flowerCharacteristics: row.flowerCharacteristics,
    foliageCharacteristics: row.foliageCharacteristics,
    fruitCharacteristics: row.fruitCharacteristics,
    pollinatorValue: row.pollinatorValue,
    wildlifeValue: row.wildlifeValue,
    toxicity: row.toxicity,
    spacingFt: row.spacingFt,
    pruning: row.pruning,
    maintenance: row.maintenance,
    seasonalMaintenance: row.seasonalMaintenance,
    regional: row.regional,
    sources: row.sources,
  };
}
