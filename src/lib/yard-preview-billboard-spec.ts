import type { Plant } from "./plants.ts";
import { plantArchetype } from "./plant-archetypes.ts";
import { BILLBOARD_TEXTURE_SLUGS } from "./yard-preview-billboard-manifest.generated.ts";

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

type BillboardSlugSet = ReadonlySet<string>;

/**
 * Ordered public URLs to try for a plant's billboard PNG.
 * Order: per-id override → plant id folder → archetype folder → _default.
 * Callers should try the next URL on load failure so a stale plant-id slug
 * can still fall through to archetype / default art.
 *
 * `slugs` defaults to the committed manifest; tests pass a fake Set to prove
 * plant-id → archetype fallthrough without writing disk art.
 */
export function resolveBillboardTextureUrlCandidates(
  plant: Plant,
  slugs: BillboardSlugSet = BILLBOARD_TEXTURE_SLUGS,
  overrides: Readonly<Record<string, string>> = BILLBOARD_TEXTURE_PATH_OVERRIDES,
): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const push = (url: string) => {
    if (seen.has(url)) return;
    seen.add(url);
    urls.push(url);
  };

  const override = overrides[plant.id];
  if (override) {
    push(override);
  } else if (slugs.has(plant.id)) {
    push(textureUrlForSlug(plant.id));
  }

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
 * Resolved public URL for a billboard PNG, or null when no committed art exists
 * (caller keeps procedural meshes).
 *
 * Prefer {@link resolveBillboardTextureUrlCandidates} when the loader can retry
 * later URLs after a 404 / decode failure.
 */
export function resolveBillboardTextureUrl(plant: Plant): string | null {
  return resolveBillboardTextureUrlCandidates(plant)[0] ?? null;
}

/** Catalog plants with committed billboard art in the 3D yard View. */
export function plantUsesBillboard(plant: Plant): boolean {
  return isBillboardEligible(plant) && resolveBillboardTextureUrl(plant) !== null;
}

/** Plant ids that currently render as billboards (derived from the catalog). */
export function billboardPlantIds(plants: readonly Plant[]): string[] {
  return plants.filter(plantUsesBillboard).map((p) => p.id);
}
