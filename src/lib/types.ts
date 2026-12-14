export type Sun = "full" | "part" | "shade";
export type Water = "low" | "moderate" | "high";
export type Soil = "loam" | "clay" | "sand" | "unknown";
export type Unit = "ft" | "m";
export type Climate =
  | "marine"
  | "arid"
  | "mediterranean"
  | "continental"
  | "humid"
  | "tropical";
export type PlantKind =
  | "tree"
  | "evergreen"
  | "shrub"
  | "perennial"
  | "grass"
  | "ground"
  | "edible";
export type BuildingSpotKind = "house" | "shop" | "shed";
export type SpotKind =
  | "bed"
  | "lawn"
  | "patio"
  | "path"
  | "water"
  | "driveway"
  | "gravel"
  | BuildingSpotKind;

export const BUILDING_SPOT_KINDS: readonly BuildingSpotKind[] = ["house", "shop", "shed"];

export const SPOT_KINDS: readonly SpotKind[] = [
  "bed",
  "lawn",
  "patio",
  "path",
  "water",
  "driveway",
  "gravel",
  "house",
  "shop",
  "shed",
];

/** Legacy persisted `structure` → `house`. */
export function normalizeSpotKind(kind: SpotKind | "structure"): SpotKind {
  return kind === "structure" ? "house" : kind;
}

export function isKnownSpotKind(kind: unknown): kind is SpotKind | "structure" {
  return typeof kind === "string" && (kind === "structure" || (SPOT_KINDS as readonly string[]).includes(kind));
}

export function isBuildingKind(kind: SpotKind): kind is BuildingSpotKind {
  return (BUILDING_SPOT_KINDS as readonly string[]).includes(kind);
}

/** Hardscape / paved surfaces where plants should not go. */
export function isNoPlantSpotKind(kind: SpotKind): boolean {
  return (
    isBuildingKind(kind) ||
    kind === "patio" ||
    kind === "path" ||
    kind === "water" ||
    kind === "driveway" ||
    kind === "gravel"
  );
}

export type Tool = "select" | SpotKind;
export type Verdict = "yes" | "marginal" | "no";

export type Spot = {
  id: string;
  kind: SpotKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  sun: Sun;
  heightFt?: number;
};

export type Placed = {
  id: string;
  plantId: string;
  x: number;
  y: number;
};

export type NorthDeg = 0 | 90 | 180 | 270;

export type Lot = {
  name: string;
  widthFt: number;
  depthFt: number;
  northDeg?: NorthDeg;
  soil: Soil;
  placeId: string;
  zoneOverride: string | null;
  spots: Spot[];
  placed: Placed[];
  /** Total project budget in USD, or null if not set */
  budgetTotalUsd: number | null;
  /** Optional separate cap for plants (landscape), in USD. */
  budgetPlantsUsd?: number | null;
  /** Optional separate cap for hardscape, in USD. */
  budgetHardscapeUsd?: number | null;
  /** When true, deterministic + AI estimates include typical install labor */
  budgetIncludesInstall: boolean;
};

export type Selection = { kind: "plant" | "spot"; id: string } | null;
