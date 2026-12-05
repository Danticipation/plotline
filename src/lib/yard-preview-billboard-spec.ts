/** Catalog plant ids rendered as billboards in View (pilot: Japanese maple only). */
export const BILLBOARD_PLANT_IDS = new Set<string>(["japanese-maple"]);

export const BILLBOARD_TEXTURE_PATHS: Record<string, string> = {
  "japanese-maple": "/textures/trees/japanese-maple/billboard.png",
};

export function plantUsesBillboard(plant: { id: string }): boolean {
  return BILLBOARD_PLANT_IDS.has(plant.id);
}