import type { Plant } from "@/lib/plants";
import type { PlantKind } from "@/lib/types";

/** Distinct 3D silhouettes. Catalog size/spread still come from the plant row. */
export const PLANT_ARCHETYPES = [
  "upright-pine",
  "columnar-cypress",
  "spreading-cedar",
  "round-magnolia",
  "lace-maple",
  "broad-oak",
  "open-canopy",
  "ornamental-flower",
  "fruit-tree",
  "shrub-mound",
  "clipped-hedge",
  "desert-spike",
  "ornamental-grass",
  "groundcover",
  "perennial-clump",
  "edible-bush",
  "vine",
] as const;

export type PlantArchetype = (typeof PLANT_ARCHETYPES)[number];

const BY_ID: Record<string, PlantArchetype> = {
  "japanese-maple": "lace-maple",
  "vine-maple": "lace-maple",
  "red-maple": "lace-maple",
  "sugar-maple": "lace-maple",
  "southern-magnolia": "round-magnolia",
  "saucer-magnolia": "round-magnolia",
  "ponderosa-pine": "upright-pine",
  "shore-pine": "upright-pine",
  "western-white-pine": "upright-pine",
  "mugo-pine": "upright-pine",
  "blue-spruce": "upright-pine",
  "douglas-fir": "upright-pine",
  "dwarf-alberta-spruce": "upright-pine",
  "italian-cypress": "columnar-cypress",
  "spartan-juniper": "columnar-cypress",
  "hicks-yew": "columnar-cypress",
  "western-red-cedar": "spreading-cedar",
  arborvitae: "spreading-cedar",
  "leyland-cypress": "spreading-cedar",
  "pfitzer-juniper": "spreading-cedar",
  "rocky-mountain-juniper": "spreading-cedar",
  "red-oak": "broad-oak",
  "live-oak": "broad-oak",
  "tulip-poplar": "broad-oak",
  sweetgum: "broad-oak",
  "lacebark-elm": "broad-oak",
  "river-birch": "open-canopy",
  "thornless-honeylocust": "open-canopy",
  "palo-verde": "open-canopy",
  "honey-mesquite": "open-canopy",
  "desert-willow": "open-canopy",
  olive: "open-canopy",
  "chinese-pistache": "open-canopy",
  "chaste-tree": "ornamental-flower",
  redbud: "ornamental-flower",
  "crape-myrtle": "ornamental-flower",
  "flowering-dogwood": "ornamental-flower",
  "kousa-dogwood": "ornamental-flower",
  "prairifire-crabapple": "ornamental-flower",
  serviceberry: "ornamental-flower",
  apple: "fruit-tree",
  "sour-cherry": "fruit-tree",
  fig: "fruit-tree",
  "meyer-lemon": "fruit-tree",
  pomegranate: "fruit-tree",
  boxwood: "clipped-hedge",
  "nellie-stevens-holly": "clipped-hedge",
  agave: "desert-spike",
  "red-yucca": "desert-spike",
  ocotillo: "desert-spike",
  "golden-barrel": "desert-spike",
  grape: "vine",
  muscadine: "vine",
  strawberry: "groundcover",
  "creeping-thyme": "groundcover",
  "angelina-sedum": "groundcover",
  ajuga: "groundcover",
  pachysandra: "groundcover",
  "mondo-grass": "groundcover",
  "sword-fern": "groundcover",
  liriope: "groundcover",
};

function haystack(plant: Plant): string {
  return `${plant.id} ${plant.name} ${plant.latin}`.toLowerCase();
}

function fromLatin(plant: Plant): PlantArchetype | null {
  const hay = haystack(plant);
  if (/\bacer\b|maple/.test(hay)) return "lace-maple";
  if (/magnolia/.test(hay)) return "round-magnolia";
  if (/\bpinus\b| pine|\bpicea\b|spruce|pseudotsuga|\bfir\b|\babies\b/.test(hay)) return "upright-pine";
  if (/cupressus sempervirens|italian cypress|spartan|hicksii|hicks yew/.test(hay)) return "columnar-cypress";
  if (/thuja|leyland|cedar|juniper|cupress|taxus|\byew\b/.test(hay)) return "spreading-cedar";
  if (/\bquercus\b|\boak\b|liriodendron|liquidambar|\bulmus\b/.test(hay)) return "broad-oak";
  if (/gleditsia|parkinsonia|prosopis|chilopsis|honeylocust|palo verde|mesquite/.test(hay)) {
    return "open-canopy";
  }
  if (/cornus|cercis|lagerstroemia|dogwood|redbud|crabapple|crape myrtle/.test(hay)) {
    return "ornamental-flower";
  }
  if (/malus domestica|citrus|ficus|punica|prunus|\bapple\b|\blemon\b|\bfig\b|pomegranate|cherry/.test(hay)) {
    return "fruit-tree";
  }
  if (/buxus|boxwood/.test(hay)) return "clipped-hedge";
  if (/agave|yucca|hesperaloe|fouquieria|echinocactus|ocotillo|cactus/.test(hay)) return "desert-spike";
  if (/\bvitis\b|\bgrape\b|muscadine/.test(hay)) return "vine";
  return null;
}

function fromKind(kind: PlantKind, heightFt: number, spreadFt: number): PlantArchetype {
  const slender = spreadFt > 0.1 && heightFt / spreadFt >= 2.4;
  switch (kind) {
    case "evergreen":
      return slender ? "columnar-cypress" : "upright-pine";
    case "tree":
      return heightFt >= 40 ? "broad-oak" : "open-canopy";
    case "shrub":
      return slender ? "clipped-hedge" : "shrub-mound";
    case "perennial":
      return "perennial-clump";
    case "grass":
      return "ornamental-grass";
    case "ground":
      return "groundcover";
    case "edible":
      return heightFt >= 8 ? "fruit-tree" : "edible-bush";
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

export function plantArchetype(plant: Plant): PlantArchetype {
  const mapped = BY_ID[plant.id];
  if (mapped) return mapped;
  return fromLatin(plant) ?? fromKind(plant.kind, plant.heightFt, plant.spreadFt);
}
