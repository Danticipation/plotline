import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
  type CanvasTexture,
  type Object3D,
} from "@/lib/three";
import { plantArchetype, type PlantArchetype } from "@/lib/plant-archetypes";
import type { Plant } from "@/lib/plants";
import { buildBillboardPlantMesh, disposeBillboardTextures } from "@/lib/yard-preview-billboards";
import { plantUsesBillboard } from "@/lib/yard-preview-billboard-spec";
import {
  canvasTextureLive,
  markSharedPreviewTexture,
  resetSharedPreviewTextures,
  singletonState,
} from "@/lib/yard-preview-texture-singleton";
import { hexToColor, makeBarkAlbedoTexture, makeFoliageAlbedoTexture } from "@/lib/yard-preview-textures";

type PreviewPalette = {
  paper: string;
  paperDeep: string;
  ink: string;
  moss: string;
  mossDeep: string;
  clay: string;
  muted: string;
};

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  return function rng() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type PlantMaps = { bark: CanvasTexture; foliage: CanvasTexture };

type PlantMapCacheState = {
  generation: number;
  maps: Map<string, PlantMaps>;
};

const PLANT_MAP_CACHE_KEY = "__plotlineYardPlantMapCache";

function plantMapCacheState(): PlantMapCacheState {
  return singletonState(PLANT_MAP_CACHE_KEY, () => ({
    generation: 0,
    maps: new Map<string, PlantMaps>(),
  }));
}

function mapsForPlant(plantId: string, foliage: Color): PlantMaps {
  const state = plantMapCacheState();
  const key = `${plantId}:${foliage.getHexString()}`;
  const hit = state.maps.get(key);
  if (
    hit &&
    hit.bark.userData.plantMapGeneration === state.generation &&
    hit.foliage.userData.plantMapGeneration === state.generation &&
    canvasTextureLive(hit.bark) &&
    canvasTextureLive(hit.foliage)
  ) {
    hit.bark.needsUpdate = true;
    hit.foliage.needsUpdate = true;
    return hit;
  }
  if (hit) state.maps.delete(key);
  const rng = mulberry32(hashId(key));
  const bark = makeBarkAlbedoTexture(rng);
  const leaf = makeFoliageAlbedoTexture(foliage, rng);
  markSharedPreviewTexture(bark);
  markSharedPreviewTexture(leaf);
  bark.userData.plantMapGeneration = state.generation;
  leaf.userData.plantMapGeneration = state.generation;
  const maps = { bark, foliage: leaf };
  state.maps.set(key, maps);
  return maps;
}

export function disposePlantMapCache() {
  const state = plantMapCacheState();
  state.generation += 1;
  for (const maps of state.maps.values()) {
    maps.bark.dispose();
    maps.foliage.dispose();
  }
  state.maps.clear();
  disposeBillboardTextures();
  resetSharedPreviewTextures();
}

function overlayMat(
  color: Color,
  overlay: boolean,
  extras: ConstructorParameters<typeof MeshStandardMaterial>[0] = {},
): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0,
    transparent: overlay,
    opacity: overlay ? 0.72 : 1,
    ...extras,
  });
}

function mark(node: Object3D, cast = true) {
  node.castShadow = cast;
  node.receiveShadow = true;
}

type BuildCtx = {
  g: Group;
  h: number;
  radius: number;
  overlay: boolean;
  selected: boolean;
  rng: () => number;
  plant: Plant;
  palette: PreviewPalette;
  trunkMat: MeshStandardMaterial;
  leafMat: MeshStandardMaterial;
  accentMat: MeshStandardMaterial;
};

function foliageFor(archetype: PlantArchetype, plant: Plant, palette: PreviewPalette): Color {
  const moss = hexToColor(palette.moss);
  const deep = hexToColor(palette.mossDeep);
  const hay = `${plant.id} ${plant.name}`.toLowerCase();
  switch (archetype) {
    case "lace-maple":
      if (hay.includes("japanese")) return new Color(0x7a3328).lerp(moss, 0.22);
      if (hay.includes("red-maple") || hay.includes("red maple")) return new Color(0x4a6a32).lerp(new Color(0x8a3a2a), 0.35);
      return moss.clone().lerp(new Color(0x6a8a3a), 0.3);
    case "round-magnolia":
      return new Color(0x1c4a2c).lerp(deep, 0.25);
    case "upright-pine":
      if (hay.includes("blue") || hay.includes("spruce")) return new Color(0x4f6f72);
      if (hay.includes("ponderosa")) return new Color(0x3f5a32);
      return deep.clone().lerp(new Color(0x2f4a28), 0.4);
    case "columnar-cypress":
      return new Color(0x163528);
    case "spreading-cedar":
      return new Color(0x1e3d2c).lerp(moss, 0.18);
    case "broad-oak":
      return moss.clone().lerp(deep, 0.45);
    case "open-canopy":
      if (hay.includes("palo")) return new Color(0x6a9a3a);
      return moss.clone().lerp(new Color(0x8aaa50), 0.35);
    case "ornamental-flower":
      return moss.clone().lerp(new Color(0x5a8a40), 0.2);
    case "fruit-tree":
      return moss.clone().lerp(new Color(0x6a9a38), 0.25);
    case "shrub-mound":
      return moss.clone().lerp(deep, 0.1);
    case "clipped-hedge":
      return new Color(0x2f5a32);
    case "desert-spike":
      return new Color(0x6a8a48).lerp(new Color(0xb8a050), 0.25);
    case "ornamental-grass":
      return moss.clone().lerp(new Color(0xc2b06a), 0.35);
    case "groundcover":
      return moss.clone().lerp(new Color(0x4a7a38), 0.2);
    case "perennial-clump":
      return moss.clone().lerp(new Color(0x5a8a48), 0.15);
    case "edible-bush":
      return moss.clone().lerp(new Color(0x3a6a28), 0.2);
    case "vine":
      return moss.clone().lerp(new Color(0x4a7a30), 0.15);
    default: {
      const _exhaustive: never = archetype;
      return _exhaustive;
    }
  }
}

function flowerColor(plant: Plant): Color {
  const hay = `${plant.id} ${plant.name}`.toLowerCase();
  if (hay.includes("redbud")) return new Color(0xb03070);
  if (hay.includes("dogwood")) return new Color(0xf4efe6);
  if (hay.includes("crabapple") || hay.includes("crape")) return new Color(0xd46a8a);
  if (hay.includes("magnolia")) return new Color(0xf6ecd8);
  if (hay.includes("lilac")) return new Color(0xb89ad4);
  if (hay.includes("hydrangea")) return new Color(0xc8d8e8);
  if (hay.includes("rose")) return new Color(0xc23a4a);
  return new Color(0xe8d8a0);
}

function fruitColor(plant: Plant): Color {
  const hay = `${plant.id} ${plant.name}`.toLowerCase();
  if (hay.includes("lemon")) return new Color(0xe8c84a);
  if (hay.includes("fig")) return new Color(0x6a3a58);
  if (hay.includes("pomegranate")) return new Color(0xa02830);
  if (hay.includes("cherry")) return new Color(0x9a1c28);
  return new Color(0xb03028);
}

function addTrunk(ctx: BuildCtx, height: number, rTop: number, rBot: number) {
  const mesh = new Mesh(new CylinderGeometry(rTop, rBot, height, 8), ctx.trunkMat);
  mesh.position.y = height / 2;
  mark(mesh);
  ctx.g.add(mesh);
  return mesh;
}

function addBlob(
  ctx: BuildCtx,
  mat: MeshStandardMaterial,
  rx: number,
  ry: number,
  rz: number,
  px: number,
  py: number,
  pz: number,
  geo: "ico" | "sphere" | "oct" = "ico",
) {
  const geometry =
    geo === "sphere"
      ? new SphereGeometry(1, 12, 10)
      : geo === "oct"
        ? new OctahedronGeometry(1, 0)
        : new IcosahedronGeometry(1, 1);
  const mesh = new Mesh(geometry, mat);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(px, py, pz);
  mark(mesh);
  ctx.g.add(mesh);
  return mesh;
}

function buildLaceMaple(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.38;
  addTrunk(ctx, trunkH, radius * 0.04, radius * 0.08);
  const stems = 6;
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + rng() * 0.25;
    const len = radius * (0.45 + rng() * 0.4);
    const branch = new Mesh(new CylinderGeometry(radius * 0.012, radius * 0.03, len, 5), ctx.trunkMat);
    branch.position.set(Math.cos(a) * len * 0.32, trunkH * (0.72 + rng() * 0.35), Math.sin(a) * len * 0.32);
    branch.rotation.z = Math.PI / 2.4;
    branch.rotation.y = -a;
    mark(branch);
    ctx.g.add(branch);
  }
  const pads = 18;
  for (let i = 0; i < pads; i++) {
    const a = rng() * Math.PI * 2;
    const r = radius * (0.12 + rng() * 0.88);
    const y = trunkH + h * (0.05 + rng() * 0.52);
    const pad = addBlob(ctx, ctx.leafMat, radius * (0.16 + rng() * 0.1), radius * (0.07 + rng() * 0.05), radius * (0.16 + rng() * 0.1), Math.cos(a) * r, y, Math.sin(a) * r, "oct");
    pad.rotation.set(rng() * 0.8, rng() * Math.PI, rng() * 0.8);
  }
}

function buildRoundMagnolia(ctx: BuildCtx) {
  const { h, radius, rng, plant } = ctx;
  const trunkH = h * 0.26;
  addTrunk(ctx, trunkH, radius * 0.12, radius * 0.2);
  addBlob(ctx, ctx.leafMat, radius * 1.02, h * 0.4, radius * 1.02, 0, trunkH + h * 0.34, 0, "sphere");
  addBlob(ctx, ctx.leafMat, radius * 0.55, h * 0.22, radius * 0.55, radius * 0.28, trunkH + h * 0.22, radius * 0.12, "sphere");
  addBlob(ctx, ctx.leafMat, radius * 0.48, h * 0.2, radius * 0.48, -radius * 0.22, trunkH + h * 0.2, -radius * 0.18, "sphere");
  const blooms = plant.id.includes("saucer") ? 10 : 7;
  for (let i = 0; i < blooms; i++) {
    const a = (i / blooms) * Math.PI * 2 + rng() * 0.2;
    const r = radius * (0.35 + rng() * 0.5);
    const flower = new Mesh(new SphereGeometry(0.18 + rng() * 0.12, 8, 6), ctx.accentMat);
    flower.position.set(Math.cos(a) * r, trunkH + h * (0.28 + rng() * 0.28), Math.sin(a) * r);
    mark(flower, false);
    ctx.g.add(flower);
  }
}

function buildUprightPine(ctx: BuildCtx) {
  const { h, radius, rng, plant } = ctx;
  const lean = plant.id === "shore-pine" ? 0.18 : 0;
  ctx.g.rotation.z = lean;
  const trunkH = h * 0.92;
  addTrunk(ctx, trunkH, radius * 0.035, radius * 0.11);
  const whorls = plant.id.includes("mugo") || plant.id.includes("alberta") ? 4 : 6;
  for (let w = 0; w < whorls; w++) {
    const t = w / Math.max(1, whorls - 1);
    const y = h * (0.2 + t * 0.72);
    const ringR = radius * (1 - t * 0.58) * (plant.id.includes("mugo") ? 1.15 : 1);
    const pads = 5;
    for (let p = 0; p < pads; p++) {
      const a = (p / pads) * Math.PI * 2 + w * 0.28 + rng() * 0.08;
      const pad = new Mesh(new ConeGeometry(ringR * 0.42, h * (0.1 + (1 - t) * 0.06), 7), ctx.leafMat);
      pad.position.set(Math.cos(a) * ringR * 0.52, y, Math.sin(a) * ringR * 0.52);
      pad.rotation.z = Math.PI / 2.5;
      pad.rotation.y = a;
      mark(pad);
      ctx.g.add(pad);
    }
  }
  const cap = new Mesh(new ConeGeometry(radius * 0.18, h * 0.12, 8), ctx.leafMat);
  cap.position.y = h * 0.96;
  mark(cap);
  ctx.g.add(cap);
}

function buildColumnarCypress(ctx: BuildCtx) {
  const { h, radius } = ctx;
  addTrunk(ctx, h * 0.12, radius * 0.08, radius * 0.12);
  const body = new Mesh(new SphereGeometry(1, 10, 16), ctx.leafMat);
  body.scale.set(radius * 0.62, h * 0.46, radius * 0.62);
  body.position.y = h * 0.48;
  mark(body);
  ctx.g.add(body);
  const tip = new Mesh(new ConeGeometry(radius * 0.38, h * 0.22, 8), ctx.leafMat);
  tip.position.y = h * 0.9;
  mark(tip);
  ctx.g.add(tip);
}

function buildSpreadingCedar(ctx: BuildCtx) {
  const { h, radius } = ctx;
  addTrunk(ctx, h * 0.2, radius * 0.07, radius * 0.12);
  const layers = 5;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const y = h * (0.16 + t * 0.7);
    const r = radius * (1.05 - t * 0.55);
    const layer = new Mesh(new ConeGeometry(r, h * 0.16, 10), ctx.leafMat);
    layer.scale.y = 0.42;
    layer.position.y = y;
    mark(layer);
    ctx.g.add(layer);
  }
}

function buildBroadOak(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.34;
  addTrunk(ctx, trunkH, radius * 0.1, radius * 0.18);
  addBlob(ctx, ctx.leafMat, radius * 1.05, h * 0.36, radius * 1.05, 0, trunkH + h * 0.3, 0, "sphere");
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.2;
    addBlob(
      ctx,
      ctx.leafMat,
      radius * (0.42 + rng() * 0.18),
      h * 0.2,
      radius * (0.42 + rng() * 0.18),
      Math.cos(a) * radius * 0.55,
      trunkH + h * (0.22 + rng() * 0.12),
      Math.sin(a) * radius * 0.55,
      "ico",
    );
  }
}

function buildOpenCanopy(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.48;
  const greenTrunk = ctx.plant.id.includes("palo");
  if (greenTrunk) ctx.trunkMat.color = new Color(0x5a7a32);
  addTrunk(ctx, trunkH, radius * 0.035, radius * 0.07);
  const arms = 5;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2;
    const len = radius * (0.7 + rng() * 0.25);
    const arm = new Mesh(new CylinderGeometry(radius * 0.012, radius * 0.028, len, 5), ctx.trunkMat);
    arm.position.set(Math.cos(a) * len * 0.4, trunkH * 0.92, Math.sin(a) * len * 0.4);
    arm.rotation.z = Math.PI / 2.8;
    arm.rotation.y = -a;
    mark(arm);
    ctx.g.add(arm);
    addBlob(ctx, ctx.leafMat, radius * 0.22, radius * 0.12, radius * 0.22, Math.cos(a) * radius * 0.7, trunkH + h * 0.12, Math.sin(a) * radius * 0.7, "oct");
  }
}

function buildOrnamentalFlower(ctx: BuildCtx) {
  const { h, radius, rng, plant } = ctx;
  const layered = plant.id.includes("dogwood");
  const trunkH = layered ? h * 0.32 : h * 0.4;
  addTrunk(ctx, trunkH, radius * 0.05, radius * 0.09);
  if (layered) {
    for (let i = 0; i < 3; i++) {
      const y = trunkH + h * (0.12 + i * 0.18);
      const r = radius * (1 - i * 0.22);
      addBlob(ctx, ctx.leafMat, r, h * 0.08, r, 0, y, 0, "sphere");
    }
  } else {
    addBlob(ctx, ctx.leafMat, radius * 0.95, h * 0.32, radius * 0.95, 0, trunkH + h * 0.22, 0, "ico");
  }
  const blooms = 12;
  for (let i = 0; i < blooms; i++) {
    const a = (i / blooms) * Math.PI * 2 + rng() * 0.15;
    const r = radius * (0.2 + rng() * 0.7);
    const flower = new Mesh(new SphereGeometry(0.14 + rng() * 0.1, 7, 6), ctx.accentMat);
    flower.position.set(Math.cos(a) * r, trunkH + h * (0.18 + rng() * 0.3), Math.sin(a) * r);
    mark(flower, false);
    ctx.g.add(flower);
  }
}

function buildFruitTree(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.36;
  addTrunk(ctx, trunkH, radius * 0.06, radius * 0.11);
  addBlob(ctx, ctx.leafMat, radius * 0.92, h * 0.34, radius * 0.92, 0, trunkH + h * 0.28, 0, "ico");
  addBlob(ctx, ctx.leafMat, radius * 0.5, h * 0.2, radius * 0.5, radius * 0.28, trunkH + h * 0.18, 0, "ico");
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.2;
    const fruit = new Mesh(new SphereGeometry(0.16, 7, 6), ctx.accentMat);
    fruit.position.set(Math.cos(a) * radius * 0.55, trunkH + h * (0.12 + rng() * 0.28), Math.sin(a) * radius * 0.55);
    mark(fruit, false);
    ctx.g.add(fruit);
  }
}

function buildShrubMound(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addBlob(ctx, ctx.leafMat, radius * 0.62, Math.max(h * 0.42, radius * 0.35), radius * 0.62, Math.cos(a) * radius * 0.32, h * 0.38, Math.sin(a) * radius * 0.32, "ico");
  }
  addBlob(ctx, ctx.leafMat, radius * 0.85, h * 0.48, radius * 0.85, 0, h * 0.4, 0, "ico");
  if (ctx.plant.kind === "shrub" && rng() > 0.35) {
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2;
      const flower = new Mesh(new SphereGeometry(0.1, 6, 5), ctx.accentMat);
      flower.position.set(Math.cos(a) * radius * 0.5, h * (0.45 + rng() * 0.25), Math.sin(a) * radius * 0.5);
      mark(flower, false);
      ctx.g.add(flower);
    }
  }
}

function buildClippedHedge(ctx: BuildCtx) {
  const { h, radius } = ctx;
  const body = new Mesh(new SphereGeometry(1, 10, 8), ctx.leafMat);
  body.scale.set(radius, h * 0.48, radius);
  body.position.y = h * 0.5;
  mark(body);
  ctx.g.add(body);
}

function buildDesertSpike(ctx: BuildCtx) {
  const { h, radius, plant } = ctx;
  if (plant.id.includes("barrel") || plant.id.includes("cactus")) {
    const body = new Mesh(new SphereGeometry(Math.max(radius, h * 0.45), 12, 10), ctx.leafMat);
    body.position.y = Math.max(radius, h * 0.45);
    body.scale.y = 1.15;
    mark(body);
    ctx.g.add(body);
    return;
  }
  if (plant.id.includes("ocotillo")) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const stem = new Mesh(new CylinderGeometry(0.04, 0.07, h, 5), ctx.leafMat);
      stem.position.set(Math.cos(a) * radius * 0.15, h / 2, Math.sin(a) * radius * 0.15);
      stem.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
      mark(stem);
      ctx.g.add(stem);
    }
    return;
  }
  const leaves = 10;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    const leaf = new Mesh(new ConeGeometry(radius * 0.12, radius * 0.9, 5), ctx.leafMat);
    leaf.position.set(Math.cos(a) * radius * 0.18, h * 0.18, Math.sin(a) * radius * 0.18);
    leaf.rotation.z = Math.PI / 2.2;
    leaf.rotation.y = a;
    mark(leaf);
    ctx.g.add(leaf);
  }
}

function buildOrnamentalGrass(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const blades = 14;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    const r = radius * (0.12 + (i % 4) * 0.18);
    const blade = new Mesh(new BoxGeometry(0.06, h * (0.75 + rng() * 0.3), 0.03), ctx.leafMat);
    blade.position.set(Math.cos(a) * r, h * 0.42, Math.sin(a) * r);
    blade.rotation.set((rng() - 0.5) * 0.35, a, (rng() - 0.5) * 0.4);
    mark(blade);
    ctx.g.add(blade);
  }
  addBlob(ctx, ctx.leafMat, radius * 0.55, h * 0.16, radius * 0.55, 0, h * 0.12, 0, "sphere");
}

function buildGroundcover(ctx: BuildCtx) {
  const { h, radius } = ctx;
  addBlob(ctx, ctx.leafMat, radius, Math.max(h * 0.55, 0.12), radius, 0, Math.max(h * 0.28, 0.08), 0, "sphere");
  addBlob(ctx, ctx.leafMat, radius * 0.55, h * 0.35, radius * 0.55, radius * 0.35, h * 0.22, radius * 0.1, "ico");
}

function buildPerennialClump(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addBlob(ctx, ctx.leafMat, radius * 0.9, h * 0.32, radius * 0.9, 0, h * 0.22, 0, "ico");
  const spikes = 7;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + rng() * 0.2;
    const spike = new Mesh(new ConeGeometry(0.08, h * 0.45, 6), ctx.accentMat);
    spike.position.set(Math.cos(a) * radius * 0.28, h * 0.55, Math.sin(a) * radius * 0.28);
    mark(spike, false);
    ctx.g.add(spike);
  }
}

function buildEdibleBush(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addTrunk(ctx, h * 0.18, radius * 0.04, radius * 0.07);
  addBlob(ctx, ctx.leafMat, radius * 0.9, h * 0.45, radius * 0.9, 0, h * 0.42, 0, "ico");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const berry = new Mesh(new SphereGeometry(0.08, 6, 5), ctx.accentMat);
    berry.position.set(Math.cos(a) * radius * 0.5, h * (0.35 + rng() * 0.25), Math.sin(a) * radius * 0.5);
    mark(berry, false);
    ctx.g.add(berry);
  }
}

function buildVine(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addBlob(ctx, ctx.leafMat, radius, h * 0.22, radius * 0.45, 0, h * 0.18, 0, "ico");
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const cane = new Mesh(new CylinderGeometry(0.03, 0.05, radius * 0.8, 5), ctx.trunkMat);
    cane.position.set(Math.cos(a) * radius * 0.3, h * 0.2, Math.sin(a) * radius * 0.3);
    cane.rotation.z = Math.PI / 2.4;
    cane.rotation.y = a;
    mark(cane);
    ctx.g.add(cane);
    const fruit = new Mesh(new SphereGeometry(0.12, 6, 5), ctx.accentMat);
    fruit.position.set(Math.cos(a) * radius * 0.55, h * (0.15 + rng() * 0.1), Math.sin(a) * radius * 0.55);
    mark(fruit, false);
    ctx.g.add(fruit);
  }
}

function buildArchetype(archetype: PlantArchetype, ctx: BuildCtx) {
  switch (archetype) {
    case "lace-maple":
      buildLaceMaple(ctx);
      return;
    case "round-magnolia":
      buildRoundMagnolia(ctx);
      return;
    case "upright-pine":
      buildUprightPine(ctx);
      return;
    case "columnar-cypress":
      buildColumnarCypress(ctx);
      return;
    case "spreading-cedar":
      buildSpreadingCedar(ctx);
      return;
    case "broad-oak":
      buildBroadOak(ctx);
      return;
    case "open-canopy":
      buildOpenCanopy(ctx);
      return;
    case "ornamental-flower":
      buildOrnamentalFlower(ctx);
      return;
    case "fruit-tree":
      buildFruitTree(ctx);
      return;
    case "shrub-mound":
      buildShrubMound(ctx);
      return;
    case "clipped-hedge":
      buildClippedHedge(ctx);
      return;
    case "desert-spike":
      buildDesertSpike(ctx);
      return;
    case "ornamental-grass":
      buildOrnamentalGrass(ctx);
      return;
    case "groundcover":
      buildGroundcover(ctx);
      return;
    case "perennial-clump":
      buildPerennialClump(ctx);
      return;
    case "edible-bush":
      buildEdibleBush(ctx);
      return;
    case "vine":
      buildVine(ctx);
      return;
    default: {
      const _exhaustive: never = archetype;
      return _exhaustive;
    }
  }
}

export function buildPlantMesh(
  plant: Plant,
  palette: PreviewPalette,
  overlay: boolean,
  selected: boolean,
): Group {
  if (plantUsesBillboard(plant)) {
    return buildBillboardPlantMesh(plant, { overlay, selected, palette });
  }
  const g = new Group();
  const h = plant.heightFt;
  const radius = plant.spreadFt / 2;
  const archetype = plantArchetype(plant);
  const foliage = foliageFor(archetype, plant, palette);
  const maps = mapsForPlant(plant.id, foliage);
  const trunkMat = overlayMat(new Color(0x5c4033).lerp(hexToColor(palette.ink), 0.2), overlay, {
    map: maps.bark,
    roughness: 0.92,
    envMapIntensity: 0.22,
  });
  trunkMat.userData.plantRole = "trunk";
  const leafMat = overlayMat(foliage, overlay, {
    map: maps.foliage,
    roughness: archetype === "round-magnolia" ? 0.38 : 0.68,
    metalness: archetype === "round-magnolia" ? 0.06 : 0,
    envMapIntensity: archetype === "round-magnolia" ? 0.62 : 0.48,
    emissive: selected ? hexToColor(palette.moss) : new Color(0x000000),
    emissiveIntensity: selected ? 0.08 : 0,
  });
  leafMat.userData.plantRole = "leaf";
  const accent =
    archetype === "fruit-tree" || archetype === "edible-bush" || archetype === "vine"
      ? fruitColor(plant)
      : flowerColor(plant);
  const accentMat = overlayMat(accent, overlay, {
    roughness: 0.42,
    metalness: 0.04,
    envMapIntensity: 0.4,
    emissive: selected ? accent.clone().multiplyScalar(0.2) : new Color(0x000000),
    emissiveIntensity: selected ? 0.06 : 0,
  });
  accentMat.userData.plantRole = "accent";
  accentMat.userData.accentHex = accent.getHex();
  const ctx: BuildCtx = {
    g,
    h,
    radius,
    overlay,
    selected,
    rng: mulberry32(hashId(plant.id)),
    plant,
    palette,
    trunkMat,
    leafMat,
    accentMat,
  };
  buildArchetype(archetype, ctx);
  return g;
}
