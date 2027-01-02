import type { Plant } from "./plants.ts";
import { plantArchetype, type PlantArchetype } from "./plant-archetypes.ts";
import { BILLBOARD_TEXTURE_SLUGS } from "./yard-preview-billboard-manifest.generated.ts";

/** Per-plant texture paths that override id / archetype folder resolution. */
export const BILLBOARD_TEXTURE_PATH_OVERRIDES: Record<string, string> = {
  "japanese-maple": "/textures/trees/japanese-maple/billboard.webp",
};

/** @deprecated Use resolveBillboardTextureUrl; kept for tests and introspection. */
export const BILLBOARD_TEXTURE_PATHS: Record<string, string> = {
  ...BILLBOARD_TEXTURE_PATH_OVERRIDES,
};

/**
 * Folder for general (category) billboard PNGs you create by hand.
 * Files live at: /textures/trees/general/<name>.png
 */
export const GENERAL_BILLBOARD_DIR = "/textures/trees/general";

/**
 * General billboard file names (without .png). Add a PNG with this name to
 * GENERAL_BILLBOARD_DIR to cover a whole plant category.
 */
export const GENERAL_BILLBOARD_FILES = [
  "deciduous-tree",
  "columnar-tree",
  "conifer-pine",
  "rounded-shrub",
  "upright-hedge",
  "flowering-perennial",
  "ornamental-grass",
  "groundcover-mound",
  "vine",
  "small-ornamental-tree",
  "desert-succulent",
  "cactus",
  "golden-barrel-cactus",
] as const;

export type GeneralBillboardFile = (typeof GENERAL_BILLBOARD_FILES)[number];

const GENERAL_BY_ARCHETYPE: Record<PlantArchetype, GeneralBillboardFile | null> = {
  "broad-oak": "deciduous-tree",
  "open-canopy": "deciduous-tree",
  "round-magnolia": "deciduous-tree",
  "lace-maple": "small-ornamental-tree",
  "ornamental-flower": "small-ornamental-tree",
  "fruit-tree": "small-ornamental-tree",
  "upright-pine": "conifer-pine",
  "spreading-cedar": "conifer-pine",
  "columnar-cypress": "columnar-tree",
  "shrub-mound": "rounded-shrub",
  "edible-bush": "rounded-shrub",
  "clipped-hedge": "upright-hedge",
  "perennial-clump": "flowering-perennial",
  "ornamental-grass": "ornamental-grass",
  "groundcover": "groundcover-mound",
  "vine": "vine",
  "desert-spike": "desert-succulent",
};

function generalBillboardUrl(file: GeneralBillboardFile): string {
  return `${GENERAL_BILLBOARD_DIR}/${file}.webp`;
}

function isCactus(plant: Plant): boolean {
  const hay = `${plant.id} ${plant.name} ${plant.latin}`.toLowerCase();
  return /cactus|echinocactus|opuntia|cereus|mammillaria|saguaro|barrel/.test(hay);
}

/** Per-plant general PNG overrides, keyed by catalog id. */
const GENERAL_BY_PLANT_ID: Partial<Record<string, GeneralBillboardFile>> = {
  "golden-barrel": "golden-barrel-cactus",
};

/**
 * Picks the closest general billboard PNG for a plant.
 * Returns null only when there is no sensible category image (use procedural).
 */
export function resolveGeneralBillboardFile(plant: Plant): GeneralBillboardFile | null {
  const byPlantId = GENERAL_BY_PLANT_ID[plant.id];
  if (byPlantId) return byPlantId;
  const archetype = plantArchetype(plant);
  if (archetype === "desert-spike") {
    return isCactus(plant) ? "cactus" : "desert-succulent";
  }
  const byArchetype = GENERAL_BY_ARCHETYPE[archetype];
  if (byArchetype) return byArchetype;

  // Safety net for any future archetype: map by plant kind.
  switch (plant.kind) {
    case "tree":
      return "deciduous-tree";
    case "evergreen":
      return "conifer-pine";
    case "shrub":
      return "rounded-shrub";
    case "perennial":
      return "flowering-perennial";
    case "grass":
      return "ornamental-grass";
    case "ground":
      return "groundcover-mound";
    case "edible":
      return plant.heightFt >= 8 ? "small-ornamental-tree" : "rounded-shrub";
    default:
      return null;
  }
}

export function resolveGeneralBillboardUrl(plant: Plant): string | null {
  const file = resolveGeneralBillboardFile(plant);
  return file ? generalBillboardUrl(file) : null;
}

function textureUrlForSlug(slug: string): string {
  return `/textures/trees/${slug}/billboard.webp`;
}

type BillboardSlugSet = ReadonlySet<string>;

/**
 * Ordered public URLs to try for a plant's billboard PNG.
 * Order: per-id override -> plant-id folder -> general category PNG -> archetype folder -> _default.
 * Callers try the next URL on load failure, so a missing specific PNG falls
 * through to the closest general PNG, then archetype/_default, then procedural fallback.
 *
 * `slugs` defaults to the committed manifest (folders that contain billboard.png).
 * Tests pass a fake Set to prove fallthrough without writing disk art.
 */
export function resolveBillboardTextureUrlCandidates(
  plant: Plant,
  slugs: BillboardSlugSet = BILLBOARD_TEXTURE_SLUGS,
  overrides: Readonly<Record<string, string>> = BILLBOARD_TEXTURE_PATH_OVERRIDES,
): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const push = (url: string | null | undefined) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    urls.push(url);
  };

  const override = overrides[plant.id];
  if (override) {
    push(override);
  } else if (slugs.has(plant.id)) {
    push(textureUrlForSlug(plant.id));
  }

  // Closest hand-made general PNG (category match).
  push(resolveGeneralBillboardUrl(plant));

  const archetype = plantArchetype(plant);
  if (slugs.has(archetype)) {
    push(textureUrlForSlug(archetype));
  }

  if (slugs.has("_default")) {
    push(textureUrlForSlug("_default"));
  }

  return urls;
}

/**
 * Resolved public URL for a billboard PNG, or null when no image exists
 * (caller keeps procedural meshes).
 *
 * Prefer {@link resolveBillboardTextureUrlCandidates} when the loader can retry
 * later URLs after a 404 / decode failure.
 */
export function resolveBillboardTextureUrl(plant: Plant): string | null {
  return resolveBillboardTextureUrlCandidates(plant)[0] ?? null;
}

/** Plants that should render as billboard sprites in the 3D yard View. */
export function plantUsesBillboard(plant: Plant): boolean {
  return resolveBillboardTextureUrl(plant) !== null;
}

/** Plant ids that currently render as billboards (derived from the catalog). */
export function billboardPlantIds(plants: readonly Plant[]): string[] {
  return plants.filter(plantUsesBillboard).map((p) => p.id);
}
