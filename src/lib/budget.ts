import { getHardscapeEconomics } from "@/lib/hardscape-economics";
import { getPlant } from "@/lib/plants";
import { getPlantEconomics, type PlantEconomics } from "@/lib/plant-economics";
import type { Lot, Placed, Spot, SpotKind } from "@/lib/types";

export type BudgetLine = {
  id: string;
  label: string;
  category: "plant" | "hardscape";
  low: number;
  high: number;
  detail?: string;
};

export type BudgetFlags = {
  includeInstall: boolean;
};

export type BudgetEstimate = {
  lines: BudgetLine[];
  plantsLow: number;
  plantsHigh: number;
  hardscapeLow: number;
  hardscapeHigh: number;
  totalLow: number;
  totalHigh: number;
  remainingLow?: number;
  remainingHigh?: number;
  overBudget: boolean;
  plantsCap?: number | null;
  hardscapeCap?: number | null;
  plantsRemainingLow?: number;
  plantsRemainingHigh?: number;
  hardscapeRemainingLow?: number;
  hardscapeRemainingHigh?: number;
  overPlantsBudget: boolean;
  overHardscapeBudget: boolean;
};

const BUDGET_HARDSCAPE_KINDS: SpotKind[] = ["bed", "lawn", "patio", "path", "water", "driveway", "gravel"];

function plantUnitCost(econ: PlantEconomics, includeInstall: boolean): { low: number; high: number } {
  const low = econ.materialLow + (includeInstall ? (econ.installLow ?? 0) : 0);
  const high = econ.materialHigh + (includeInstall ? (econ.installHigh ?? 0) : 0);
  return { low, high };
}

export function estimatePlacedCost(placed: Placed[], flags: BudgetFlags): { lines: BudgetLine[]; low: number; high: number } {
  const lines: BudgetLine[] = [];
  let low = 0;
  let high = 0;
  for (const item of placed) {
    const plant = getPlant(item.plantId);
    const econ = getPlantEconomics(item.plantId);
    if (!plant || !econ) continue;
    const unit = plantUnitCost(econ, flags.includeInstall);
    low += unit.low;
    high += unit.high;
    lines.push({
      id: item.id,
      label: plant.name,
      category: "plant",
      low: unit.low,
      high: unit.high,
    });
  }
  return { lines, low, high };
}

function spotAreaSqFt(spot: Spot): number {
  return Math.max(0, spot.w) * Math.max(0, spot.h);
}

export function estimateHardscapeCost(spots: Spot[], flags: BudgetFlags): { lines: BudgetLine[]; low: number; high: number } {
  const lines: BudgetLine[] = [];
  let low = 0;
  let high = 0;
  for (const spot of spots) {
    if (!BUDGET_HARDSCAPE_KINDS.includes(spot.kind)) continue;
    const econ = getHardscapeEconomics(spot.kind);
    if (!econ) continue;
    const area = spotAreaSqFt(spot);
    if (area <= 0) continue;
    const materialLow = econ.materialLow * area;
    const materialHigh = econ.materialHigh * area;
    const installLow = flags.includeInstall ? econ.installLow * area : 0;
    const installHigh = flags.includeInstall ? econ.installHigh * area : 0;
    const rowLow = materialLow + installLow;
    const rowHigh = materialHigh + installHigh;
    low += rowLow;
    high += rowHigh;
    lines.push({
      id: spot.id,
      label: `${spot.name} (${econ.label})`,
      category: "hardscape",
      low: rowLow,
      high: rowHigh,
      detail: `${Math.round(area)} sq ft`,
    });
  }
  return { lines, low, high };
}

export function estimateLotBudget(lot: Lot, flags: BudgetFlags): BudgetEstimate {
  const plants = estimatePlacedCost(lot.placed, flags);
  const hardscape = estimateHardscapeCost(lot.spots, flags);
  const totalLow = plants.low + hardscape.low;
  const totalHigh = plants.high + hardscape.high;
  const budget =
    typeof lot.budgetTotalUsd === "number" && Number.isFinite(lot.budgetTotalUsd) ? lot.budgetTotalUsd : null;
  let remainingLow: number | undefined;
  let remainingHigh: number | undefined;
  let overBudget = false;
  if (budget != null && budget > 0) {
    remainingLow = budget - totalHigh;
    remainingHigh = budget - totalLow;
    overBudget = totalLow > budget;
  }
  const capOf = (value: number | null | undefined) =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  const plantsCap = capOf(lot.budgetPlantsUsd);
  const hardscapeCap = capOf(lot.budgetHardscapeUsd);
  const overPlantsBudget = plantsCap != null && plants.low > plantsCap;
  const overHardscapeBudget = hardscapeCap != null && hardscape.low > hardscapeCap;
  return {
    lines: [...plants.lines, ...hardscape.lines],
    plantsLow: plants.low,
    plantsHigh: plants.high,
    hardscapeLow: hardscape.low,
    hardscapeHigh: hardscape.high,
    totalLow,
    totalHigh,
    remainingLow,
    remainingHigh,
    overBudget: overBudget || overPlantsBudget || overHardscapeBudget,
    plantsCap,
    hardscapeCap,
    plantsRemainingLow: plantsCap != null ? plantsCap - plants.high : undefined,
    plantsRemainingHigh: plantsCap != null ? plantsCap - plants.low : undefined,
    hardscapeRemainingLow: hardscapeCap != null ? hardscapeCap - hardscape.high : undefined,
    hardscapeRemainingHigh: hardscapeCap != null ? hardscapeCap - hardscape.low : undefined,
    overPlantsBudget,
    overHardscapeBudget,
  };
}

export function formatUsdBand(low: number, high: number): string {
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  if (Math.round(low) === Math.round(high)) return fmt(low);
  return `${fmt(low)}–${fmt(high)}`;
}