import { PLANTS } from "@/lib/plants";
import type { PlantKind } from "@/lib/types";

/** Typical retail material + optional install bands (USD). Ranges are illustrative US averages. */
export type EconomicsUnit = "each" | "per_sqft" | "per_linear_ft";

export type PlantEconomics = {
  materialLow: number;
  materialHigh: number;
  installLow?: number;
  installHigh?: number;
  unit: EconomicsUnit;
  maintenanceAnnualLow?: number;
  maintenanceAnnualHigh?: number;
};

const BY_KIND: Record<PlantKind, PlantEconomics> = {
  tree: {
    materialLow: 85,
    materialHigh: 420,
    installLow: 150,
    installHigh: 750,
    unit: "each",
    maintenanceAnnualLow: 0,
    maintenanceAnnualHigh: 150,
  },
  evergreen: {
    materialLow: 45,
    materialHigh: 280,
    installLow: 75,
    installHigh: 400,
    unit: "each",
    maintenanceAnnualLow: 25,
    maintenanceAnnualHigh: 120,
  },
  shrub: {
    materialLow: 22,
    materialHigh: 95,
    installLow: 35,
    installHigh: 120,
    unit: "each",
    maintenanceAnnualLow: 15,
    maintenanceAnnualHigh: 60,
  },
  perennial: {
    materialLow: 8,
    materialHigh: 28,
    installLow: 12,
    installHigh: 45,
    unit: "each",
    maintenanceAnnualLow: 5,
    maintenanceAnnualHigh: 25,
  },
  grass: {
    materialLow: 12,
    materialHigh: 45,
    installLow: 25,
    installHigh: 85,
    unit: "each",
    maintenanceAnnualLow: 20,
    maintenanceAnnualHigh: 80,
  },
  ground: {
    materialLow: 4,
    materialHigh: 18,
    installLow: 8,
    installHigh: 35,
    unit: "each",
    maintenanceAnnualLow: 5,
    maintenanceAnnualHigh: 30,
  },
  edible: {
    materialLow: 35,
    materialHigh: 120,
    installLow: 50,
    installHigh: 200,
    unit: "each",
    maintenanceAnnualLow: 25,
    maintenanceAnnualHigh: 90,
  },
};

/** Specimen or specialty pricing overrides (still defaults for anything missing). */
const OVERRIDES: Partial<Record<string, Partial<PlantEconomics>>> = {
  "japanese-maple": { materialLow: 120, materialHigh: 650, installLow: 200, installHigh: 900 },
  "blue-spruce": { materialLow: 95, materialHigh: 380, installLow: 150, installHigh: 550 },
  "southern-magnolia": { materialLow: 150, materialHigh: 520, installLow: 250, installHigh: 900 },
  "olive": { materialLow: 110, materialHigh: 450, installLow: 175, installHigh: 700 },
  "live-oak": { materialLow: 200, materialHigh: 850, installLow: 350, installHigh: 1200 },
  "palo-verde": { materialLow: 75, materialHigh: 320, installLow: 125, installHigh: 500 },
  "agave": { materialLow: 25, materialHigh: 85, installLow: 40, installHigh: 120 },
  "apple": { materialLow: 45, materialHigh: 95, installLow: 75, installHigh: 150 },
  "meyer-lemon": { materialLow: 55, materialHigh: 140, installLow: 85, installHigh: 175 },
  "fig": { materialLow: 40, materialHigh: 110, installLow: 65, installHigh: 140 },
  "blueberry": { materialLow: 28, materialHigh: 55, installLow: 40, installHigh: 75 },
};

function economicsForPlant(plantId: string, kind: PlantKind): PlantEconomics {
  const base = BY_KIND[kind];
  const patch = OVERRIDES[plantId];
  return patch ? { ...base, ...patch, unit: "each" } : { ...base };
}

export const PLANT_ECONOMICS: Record<string, PlantEconomics> = Object.fromEntries(
  PLANTS.map((plant) => [plant.id, economicsForPlant(plant.id, plant.kind)]),
);

export function getPlantEconomics(plantId: string): PlantEconomics | null {
  return PLANT_ECONOMICS[plantId] ?? null;
}