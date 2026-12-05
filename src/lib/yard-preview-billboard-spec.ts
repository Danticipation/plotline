import type { Plant } from "@/lib/plants";
import { plantArchetype } from "@/lib/plant-archetypes";
import { BILLBOARD_TEXTURE_SLUGS } from "@/lib/yard-preview-billboard-manifest.generated";

/** Per-plant texture paths that override id / archetype folder resolution. */
export const BILLBOARD_TEXTURE_PATH_OVERRIDES: Record<string, string> = {
  "japanese-maple": "/textures/trees/japanese-maple/billboard.png",
};

/** @deprecated Use resolveBillboardTextureUrl; kept for tests and introspection. */
export const BILLBOARD_TEXTURE_PATHS: Record<string, string> = {
  ...BILLBOARD_TEXTURE_PATH_OVERRIDES,
};

const TREE_LIKE_KINDS = new Set<Plant["kind"]>(["tree", "evergreen"]);

function isBillboardEligible(plant: Plant): boolean {
  if (TREE_LIKE_KINDS.has(plant.kind)) return true;
  if (plant.kind === "edible" && plant.heightFt >= 8) return true;
  return false;
}

function textureUrlForSlug(slug: string): string {
  return `/textures/trees/${slug}/billboard.png`;
}

/**
 * Resolved public URL for a billboard PNG, or null when no committed art exists
 * (caller keeps procedural meshes).
 *
 * Order: per-id override → plant id folder → archetype folder → _default.
 */
export function resolveBillboardTextureUrl(plant: Plant): string | null {
  const override = BILLBOARD_TEXTURE_PATH_OVERRIDES[plant.id];
  if (override) return override;

  if (BILLBOARD_TEXTURE_SLUGS.has(plant.id)) {
    return textureUrlForSlug(plant.id);
  }

  const archetype = plantArchetype(plant);
  if (BILLBOARD_TEXTURE_SLUGS.has(archetype)) {
    return textureUrlForSlug(archetype);
  }

  if (BILLBOARD_TEXTURE_SLUGS.has("_default")) {
    return textureUrlForSlug("_default");
  }

  return null;
}

/** Catalog plants with committed billboard art in the 3D yard View. */
export function plantUsesBillboard(plant: Plant): boolean {
  return isBillboardEligible(plant) && resolveBillboardTextureUrl(plant) !== null;
}

/** Plant ids that currently render as billboards (derived from the catalog). */
export function billboardPlantIds(plants: readonly Plant[]): string[] {
  return plants.filter(plantUsesBillboard).map((p) => p.id);
}