import type { Plant } from "@/lib/plants";

export const GROWTH_YEARS = [0, 2, 5, 10] as const;

export type GrowthYear = (typeof GROWTH_YEARS)[number];

/** `"mature"` keeps the existing mature-size preview; a year shows an estimate. */
export type GrowthView = "mature" | GrowthYear;

export type GrowthRate = NonNullable<Plant["growthRate"]>;

export const GROWTH_ESTIMATE_NOTE =
  "Illustrative estimate only: each plant shrinks toward a nursery start using its catalog growth rate and mature size. Real growth varies with climate, soil, water, and care.";

const TIME_CONSTANT_YEARS: Record<GrowthRate, number> = {
  fast: 2.5,
  moderate: 4.5,
  slow: 8,
};

/** Share of mature size a freshly planted specimen shows at Year 0. */
const NURSERY_START_FRACTION = 0.1;

/**
 * Illustrative share (0–1) of mature height and spread a plant shows after `year` years.
 * Built from an exponential approach to mature size whose speed depends only on the
 * catalog growth rate; it is not a species-specific growth curve.
 */
export function growthFraction(growthRate: GrowthRate | undefined, year: number): number {
  const rate: GrowthRate = growthRate ?? "moderate";
  const t = Number.isFinite(year) ? Math.max(0, year) : 0;
  const approach = 1 - Math.exp(-t / TIME_CONSTANT_YEARS[rate]);
  return NURSERY_START_FRACTION + (1 - NURSERY_START_FRACTION) * approach;
}

/** Render scale for one plant at the chosen growth view. Mature view is always 1. */
export function plantGrowthScale(plant: Pick<Plant, "growthRate">, view: GrowthView): number {
  if (view === "mature") return 1;
  return growthFraction(plant.growthRate, view);
}

export function isGrowthEstimate(view: GrowthView): view is GrowthYear {
  return view !== "mature";
}
