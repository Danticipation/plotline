import type { SpotKind } from "@/lib/types";

/** Typical installed hardscape bands (USD). Documented as US regional averages — not quotes. */
export type HardscapeUnit = "per_sqft" | "per_linear_ft" | "lump";

export type HardscapeEconomics = {
  label: string;
  materialLow: number;
  materialHigh: number;
  installLow: number;
  installHigh: number;
  unit: HardscapeUnit;
  /** Notes for maintainers / AI prompts */
  note: string;
};

export const HARDSCAPE_ECONOMICS: Partial<Record<SpotKind, HardscapeEconomics>> = {
  bed: {
    label: "Planting bed (soil, mulch, edging)",
    materialLow: 4,
    materialHigh: 12,
    installLow: 6,
    installHigh: 18,
    unit: "per_sqft",
    note: "Empty bed prep; plants priced separately.",
  },
  lawn: {
    label: "Lawn (sod or seed)",
    materialLow: 0.35,
    materialHigh: 1.25,
    installLow: 0.5,
    installHigh: 2,
    unit: "per_sqft",
    note: "Sod at the high end; seed at the low end.",
  },
  patio: {
    label: "Patio (concrete, pavers, or stone)",
    materialLow: 12,
    materialHigh: 45,
    installLow: 8,
    installHigh: 35,
    unit: "per_sqft",
    note: "Concrete low; cut stone high.",
  },
  path: {
    label: "Walk path",
    materialLow: 18,
    materialHigh: 55,
    installLow: 12,
    installHigh: 40,
    unit: "per_sqft",
    note: "Stepping stones low; mortared pavers high. Area = rectangle on plan.",
  },
  driveway: {
    label: "Driveway (asphalt or concrete)",
    materialLow: 8,
    materialHigh: 22,
    installLow: 6,
    installHigh: 18,
    unit: "per_sqft",
    note: "Gravel low; poured concrete high.",
  },
  gravel: {
    label: "Gravel (pea gravel or decomposed granite)",
    materialLow: 2,
    materialHigh: 6,
    installLow: 1.5,
    installHigh: 4,
    unit: "per_sqft",
    note: "Decomposed granite low; washed pea gravel high. Edging extra.",
  },
  water: {
    label: "Water feature (pond or fountain basin)",
    materialLow: 25,
    materialHigh: 85,
    installLow: 20,
    installHigh: 75,
    unit: "per_sqft",
    note: "Small basin/low pond; plumbing extra.",
  },
};

export function getHardscapeEconomics(kind: SpotKind): HardscapeEconomics | null {
  return HARDSCAPE_ECONOMICS[kind] ?? null;
}