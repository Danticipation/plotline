import {
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  SphereGeometry,
  Vector2,
  type CanvasTexture,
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
import { hexToColor, makeBarkAlbedoTexture, makeBarkNormalTexture, makeFoliageAlbedoTexture, makeFoliageNormalTexture } from "@/lib/yard-preview-textures";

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

type PlantMaps = { bark: CanvasTexture; foliage: CanvasTexture; barkNormal: CanvasTexture; foliageNormal: CanvasTexture };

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
    hit.barkNormal.userData.plantMapGeneration === state.generation &&
    hit.foliageNormal.userData.plantMapGeneration === state.generation &&
    canvasTextureLive(hit.bark) &&
    canvasTextureLive(hit.foliage) &&
    canvasTextureLive(hit.barkNormal) &&
    canvasTextureLive(hit.foliageNormal)
  ) {
    hit.bark.needsUpdate = true;
    hit.foliage.needsUpdate = true;
    hit.barkNormal.needsUpdate = true;
    hit.foliageNormal.needsUpdate = true;
    return hit;
  }
  if (hit) state.maps.delete(key);
  const rng = mulberry32(hashId(key));
  const bark = makeBarkAlbedoTexture(rng);
  const leaf = makeFoliageAlbedoTexture(foliage, rng);
  const barkNormal = makeBarkNormalTexture(rng);
  const foliageNormal = makeFoliageNormalTexture(foliage, rng);
  markSharedPreviewTexture(bark);
  markSharedPreviewTexture(leaf);
  markSharedPreviewTexture(barkNormal);
  markSharedPreviewTexture(foliageNormal);
  bark.userData.plantMapGeneration = state.generation;
  leaf.userData.plantMapGeneration = state.generation;
  barkNormal.userData.plantMapGeneration = state.generation;
  foliageNormal.userData.plantMapGeneration = state.generation;
  const maps = { bark, foliage: leaf, barkNormal, foliageNormal };
  state.maps.set(key, maps);
  return maps;
}

export function disposePlantMapCache() {
  const state = plantMapCacheState();
  state.generation += 1;
  for (const maps of state.maps.values()) {
    maps.bark.dispose();
    maps.foliage.dispose();
    maps.barkNormal.dispose();
    maps.foliageNormal.dispose();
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
  leafShadeMat: MeshStandardMaterial;
  accentMat: MeshStandardMaterial;
};

const foliageDummy = new Object3D();

function foliageGeometry(kind: "ico" | "sphere" | "oct" | "cone" | "blade") {
  if (kind === "sphere") return new SphereGeometry(1, 10, 8);
  if (kind === "oct") return new OctahedronGeometry(1, 1);
  if (kind === "cone") return new ConeGeometry(1, 1.55, 7);
  if (kind === "blade") return new BoxGeometry(1, 1, 1);
  return new IcosahedronGeometry(1, 1);
}

function addFoliageInstances(
  ctx: BuildCtx,
  count: number,
  geo: "ico" | "sphere" | "oct" | "cone" | "blade",
  place: (i: number, dummy: Object3D) => void,
  shade = false,
) {
  const mesh = new InstancedMesh(foliageGeometry(geo), shade ? ctx.leafShadeMat : ctx.leafMat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  for (let i = 0; i < count; i++) {
    foliageDummy.position.set(0, 0, 0);
    foliageDummy.rotation.set(0, 0, 0);
    foliageDummy.scale.set(1, 1, 1);
    place(i, foliageDummy);
    foliageDummy.updateMatrix();
    mesh.setMatrixAt(i, foliageDummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  ctx.g.add(mesh);
  return mesh;
}

function addLimb(
  ctx: BuildCtx,
  px: number,
  py: number,
  pz: number,
  length: number,
  rBot: number,
  rTop: number,
  pitch: number,
  yaw: number,
) {
  const mesh = new Mesh(new CylinderGeometry(Math.max(0.012, rTop), Math.max(0.016, rBot), length, 8), ctx.trunkMat);
  mesh.position.set(px, py, pz);
  mesh.rotation.order = "YZX";
  mesh.rotation.y = yaw;
  mesh.rotation.z = pitch;
  mesh.translateY(length / 2);
  mark(mesh);
  ctx.g.add(mesh);
  return mesh;
}

function addGroundShadow(ctx: BuildCtx) {
  const mat = new MeshStandardMaterial({
    color: 0x1c2418,
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: ctx.overlay ? 0.1 : 0.2,
    depthWrite: false,
  });
  mat.userData.plantRole = "shadow";
  const disc = new Mesh(new CircleGeometry(ctx.radius * 0.88, 18), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.025;
  disc.renderOrder = -1;
  ctx.g.add(disc);
}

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
  const mesh = new Mesh(new CylinderGeometry(rTop, rBot, height, 10), ctx.trunkMat);
  mesh.position.y = height / 2;
  mark(mesh);
  ctx.g.add(mesh);
  const flare = new Mesh(new CylinderGeometry(rBot * 1.35, rBot * 1.7, Math.min(0.55, height * 0.12), 10), ctx.trunkMat);
  flare.position.y = Math.min(0.28, height * 0.06);
  mark(flare);
  ctx.g.add(flare);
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
        ? new OctahedronGeometry(1, 1)
        : new IcosahedronGeometry(1, 1);
  const mesh = new Mesh(geometry, mat);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(px, py, pz);
  mark(mesh);
  ctx.g.add(mesh);
  return mesh;
}

function addAccents(ctx: BuildCtx, count: number, y0: number, ySpan: number, r0: number, rSpan: number, size: number) {
  const { rng } = ctx;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.28;
    const r = r0 + rng() * rSpan;
    const flower = new Mesh(new SphereGeometry(size * (0.7 + rng() * 0.55), 7, 6), ctx.accentMat);
    flower.position.set(Math.cos(a) * r, y0 + rng() * ySpan, Math.sin(a) * r);
    mark(flower, false);
    ctx.g.add(flower);
  }
}

function buildLaceMaple(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.34;
  addTrunk(ctx, trunkH, radius * 0.035, radius * 0.075);
  const stems = 8;
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + rng() * 0.2;
    const len = radius * (0.55 + rng() * 0.42);
    const lift = trunkH * (0.55 + rng() * 0.4);
    addLimb(ctx, Math.cos(a) * radius * 0.04, lift, Math.sin(a) * radius * 0.04, len, radius * 0.028, radius * 0.01, Math.PI / 2.15, -a);
  }
  addFoliageInstances(ctx, 28, "oct", (i, dummy) => {
    const a = rng() * Math.PI * 2;
    const r = radius * (0.08 + (i / 28) * 0.9);
    dummy.position.set(Math.cos(a) * r, trunkH + h * (0.08 + rng() * 0.5), Math.sin(a) * r);
    dummy.rotation.set(rng() * 0.9, rng() * Math.PI, rng() * 0.9);
    const s = radius * (0.14 + rng() * 0.11);
    dummy.scale.set(s, s * (0.42 + rng() * 0.22), s);
  });
  addFoliageInstances(
    ctx,
    10,
    "oct",
    (i, dummy) => {
      const a = (i / 10) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * radius * 0.38, trunkH + h * 0.22, Math.sin(a) * radius * 0.38);
      dummy.scale.set(radius * 0.22, radius * 0.1, radius * 0.22);
    },
    true,
  );
}

function buildRoundMagnolia(ctx: BuildCtx) {
  const { h, radius, rng, plant } = ctx;
  const trunkH = h * 0.24;
  addTrunk(ctx, trunkH, radius * 0.11, radius * 0.2);
  addBlob(ctx, ctx.leafMat, radius * 1.02, h * 0.42, radius * 1.02, 0, trunkH + h * 0.36, 0, "sphere");
  addFoliageInstances(ctx, 8, "sphere", (i, dummy) => {
    const a = (i / 8) * Math.PI * 2 + rng() * 0.15;
    dummy.position.set(Math.cos(a) * radius * 0.55, trunkH + h * (0.18 + rng() * 0.22), Math.sin(a) * radius * 0.48);
    dummy.scale.set(radius * (0.38 + rng() * 0.16), h * 0.18, radius * (0.38 + rng() * 0.14));
  });
  addFoliageInstances(
    ctx,
    4,
    "sphere",
    (i, dummy) => {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      dummy.position.set(Math.cos(a) * radius * 0.22, trunkH + h * 0.2, Math.sin(a) * radius * 0.22);
      dummy.scale.set(radius * 0.42, h * 0.16, radius * 0.42);
    },
    true,
  );
  addAccents(ctx, plant.id.includes("saucer") ? 14 : 10, trunkH + h * 0.26, h * 0.32, radius * 0.3, radius * 0.55, 0.22);
}

function buildUprightPine(ctx: BuildCtx) {
  const { h, radius, rng, plant } = ctx;
  const lean = plant.id === "shore-pine" ? 0.16 : 0;
  ctx.g.rotation.z = lean;
  const trunkH = h * 0.94;
  addTrunk(ctx, trunkH, radius * 0.03, radius * 0.12);
  const dwarf = plant.id.includes("mugo") || plant.id.includes("alberta");
  const whorls = dwarf ? 5 : 8;
  const pads = dwarf ? 5 : 6;
  addFoliageInstances(ctx, whorls * pads, "cone", (i, dummy) => {
    const w = Math.floor(i / pads);
    const p = i % pads;
    const t = w / Math.max(1, whorls - 1);
    const y = h * (0.16 + t * 0.76);
    const ringR = radius * (1.02 - t * 0.62) * (dwarf ? 1.12 : 1);
    const a = (p / pads) * Math.PI * 2 + w * 0.31 + rng() * 0.06;
    dummy.position.set(Math.cos(a) * ringR * 0.48, y, Math.sin(a) * ringR * 0.48);
    dummy.rotation.set(0, a, Math.PI / 2.35 + (1 - t) * 0.12);
    dummy.scale.set(ringR * 0.4, h * (0.09 + (1 - t) * 0.07), ringR * 0.4);
  });
  const cap = new Mesh(new ConeGeometry(radius * 0.2, h * 0.14, 9), ctx.leafMat);
  cap.position.y = h * 0.97;
  mark(cap);
  ctx.g.add(cap);
}

function buildColumnarCypress(ctx: BuildCtx) {
  const { h, radius } = ctx;
  addTrunk(ctx, h * 0.1, radius * 0.07, radius * 0.11);
  const body = new Mesh(new SphereGeometry(1, 12, 18), ctx.leafMat);
  body.scale.set(radius * 0.58, h * 0.46, radius * 0.58);
  body.position.y = h * 0.46;
  mark(body);
  ctx.g.add(body);
  addBlob(ctx, ctx.leafShadeMat, radius * 0.42, h * 0.28, radius * 0.42, 0, h * 0.38, radius * 0.08, "sphere");
  const tip = new Mesh(new ConeGeometry(radius * 0.36, h * 0.26, 10), ctx.leafMat);
  tip.position.y = h * 0.9;
  mark(tip);
  ctx.g.add(tip);
}

function buildSpreadingCedar(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addTrunk(ctx, h * 0.18, radius * 0.06, radius * 0.12);
  const layers = 7;
  addFoliageInstances(ctx, layers, "cone", (i, dummy) => {
    const t = i / (layers - 1);
    dummy.position.y = h * (0.14 + t * 0.74);
    dummy.rotation.y = rng() * 0.4;
    const r = radius * (1.08 - t * 0.58);
    dummy.scale.set(r, h * 0.07, r);
  });
}

function buildBroadOak(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.32;
  addTrunk(ctx, trunkH, radius * 0.09, radius * 0.2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.12;
    addLimb(ctx, Math.cos(a) * radius * 0.05, trunkH * 0.82, Math.sin(a) * radius * 0.05, radius * (0.45 + rng() * 0.25), radius * 0.05, radius * 0.02, Math.PI / 2.5, -a);
  }
  addBlob(ctx, ctx.leafMat, radius * 1.05, h * 0.38, radius * 1.05, 0, trunkH + h * 0.32, 0, "sphere");
  addFoliageInstances(ctx, 9, "ico", (i, dummy) => {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.18;
    dummy.position.set(Math.cos(a) * radius * 0.62, trunkH + h * (0.2 + rng() * 0.18), Math.sin(a) * radius * 0.62);
    const s = radius * (0.38 + rng() * 0.2);
    dummy.scale.set(s, h * 0.2, s);
  });
  addFoliageInstances(
    ctx,
    4,
    "ico",
    (i, dummy) => {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      dummy.position.set(Math.cos(a) * radius * 0.28, trunkH + h * 0.18, Math.sin(a) * radius * 0.28);
      dummy.scale.set(radius * 0.4, h * 0.16, radius * 0.4);
    },
    true,
  );
}

function buildOpenCanopy(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.5;
  if (ctx.plant.id.includes("palo")) ctx.trunkMat.color = new Color(0x5a7a32);
  addTrunk(ctx, trunkH, radius * 0.03, radius * 0.065);
  const arms = 7;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + rng() * 0.1;
    const len = radius * (0.72 + rng() * 0.28);
    addLimb(ctx, Math.cos(a) * radius * 0.03, trunkH * 0.9, Math.sin(a) * radius * 0.03, len, radius * 0.024, radius * 0.01, Math.PI / 2.55, -a);
  }
  addFoliageInstances(ctx, arms * 2, "oct", (i, dummy) => {
    const a = (i / (arms * 2)) * Math.PI * 2 + rng() * 0.2;
    dummy.position.set(Math.cos(a) * radius * (0.45 + rng() * 0.45), trunkH + h * (0.04 + rng() * 0.18), Math.sin(a) * radius * (0.45 + rng() * 0.45));
    dummy.rotation.set(rng() * 0.6, a, rng() * 0.6);
    dummy.scale.set(radius * 0.2, radius * 0.1, radius * 0.2);
  });
}

function buildOrnamentalFlower(ctx: BuildCtx) {
  const { h, radius, rng, plant } = ctx;
  const layered = plant.id.includes("dogwood");
  const trunkH = layered ? h * 0.3 : h * 0.38;
  addTrunk(ctx, trunkH, radius * 0.045, radius * 0.085);
  if (layered) {
    addFoliageInstances(ctx, 3, "sphere", (i, dummy) => {
      dummy.position.y = trunkH + h * (0.12 + i * 0.18);
      const r = radius * (1 - i * 0.22);
      dummy.scale.set(r, h * 0.09, r);
    });
  } else {
    addBlob(ctx, ctx.leafMat, radius * 0.95, h * 0.34, radius * 0.95, 0, trunkH + h * 0.24, 0, "ico");
    addFoliageInstances(ctx, 5, "ico", (i, dummy) => {
      const a = (i / 5) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * radius * 0.48, trunkH + h * 0.18, Math.sin(a) * radius * 0.48);
      dummy.scale.set(radius * 0.32, h * 0.14, radius * 0.32);
    });
  }
  addAccents(ctx, 16, trunkH + h * 0.16, h * 0.32, radius * 0.18, radius * 0.7, 0.15);
}

function buildFruitTree(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  const trunkH = h * 0.34;
  addTrunk(ctx, trunkH, radius * 0.055, radius * 0.11);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addLimb(ctx, Math.cos(a) * radius * 0.04, trunkH * 0.88, Math.sin(a) * radius * 0.04, radius * 0.55, radius * 0.03, radius * 0.012, Math.PI / 2.4, -a);
  }
  addBlob(ctx, ctx.leafMat, radius * 0.92, h * 0.34, radius * 0.92, 0, trunkH + h * 0.28, 0, "ico");
  addFoliageInstances(ctx, 5, "ico", (i, dummy) => {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.15;
    dummy.position.set(Math.cos(a) * radius * 0.5, trunkH + h * 0.18, Math.sin(a) * radius * 0.5);
    dummy.scale.set(radius * 0.38, h * 0.16, radius * 0.38);
  });
  addAccents(ctx, 12, trunkH + h * 0.12, h * 0.28, radius * 0.28, radius * 0.45, 0.16);
}

function buildShrubMound(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addFoliageInstances(ctx, 7, "ico", (i, dummy) => {
    const a = (i / 7) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius * 0.32, h * (0.32 + rng() * 0.1), Math.sin(a) * radius * 0.32);
    dummy.scale.set(radius * 0.55, Math.max(h * 0.38, radius * 0.32), radius * 0.55);
  });
  addBlob(ctx, ctx.leafMat, radius * 0.88, h * 0.5, radius * 0.88, 0, h * 0.42, 0, "ico");
  if (ctx.plant.kind === "shrub" && rng() > 0.28) {
    addAccents(ctx, 8, h * 0.42, h * 0.28, radius * 0.2, radius * 0.45, 0.11);
  }
}

function buildClippedHedge(ctx: BuildCtx) {
  const { h, radius } = ctx;
  const body = new Mesh(new SphereGeometry(1, 12, 10), ctx.leafMat);
  body.scale.set(radius, h * 0.5, radius);
  body.position.y = h * 0.5;
  mark(body);
  ctx.g.add(body);
  addBlob(ctx, ctx.leafShadeMat, radius * 0.72, h * 0.32, radius * 0.72, radius * 0.12, h * 0.38, 0, "sphere");
}

function buildDesertSpike(ctx: BuildCtx) {
  const { h, radius, plant } = ctx;
  if (plant.id.includes("barrel") || plant.id.includes("cactus")) {
    const body = new Mesh(new SphereGeometry(Math.max(radius, h * 0.45), 14, 12), ctx.leafMat);
    body.position.y = Math.max(radius, h * 0.45);
    body.scale.y = 1.18;
    mark(body);
    ctx.g.add(body);
    return;
  }
  if (plant.id.includes("ocotillo")) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const stem = new Mesh(new CylinderGeometry(0.035, 0.065, h * (0.85 + (i % 3) * 0.08), 6), ctx.leafMat);
      stem.position.set(Math.cos(a) * radius * 0.16, h / 2, Math.sin(a) * radius * 0.16);
      stem.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
      mark(stem);
      ctx.g.add(stem);
    }
    return;
  }
  addFoliageInstances(ctx, 14, "cone", (i, dummy) => {
    const a = (i / 14) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius * 0.16, h * 0.16, Math.sin(a) * radius * 0.16);
    dummy.rotation.set(0, a, Math.PI / 2.15);
    dummy.scale.set(radius * 0.12, radius * 0.95, radius * 0.12);
  });
}

function buildOrnamentalGrass(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addFoliageInstances(ctx, 22, "blade", (i, dummy) => {
    const a = (i / 22) * Math.PI * 2;
    const r = radius * (0.08 + (i % 5) * 0.16);
    dummy.position.set(Math.cos(a) * r, h * 0.42, Math.sin(a) * r);
    dummy.rotation.set((rng() - 0.5) * 0.45, a, (rng() - 0.5) * 0.5);
    dummy.scale.set(0.05, h * (0.7 + rng() * 0.35), 0.03);
  });
  addBlob(ctx, ctx.leafMat, radius * 0.58, h * 0.16, radius * 0.58, 0, h * 0.12, 0, "sphere");
}

function buildGroundcover(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addBlob(ctx, ctx.leafMat, radius, Math.max(h * 0.5, 0.12), radius, 0, Math.max(h * 0.26, 0.08), 0, "sphere");
  addFoliageInstances(ctx, 5, "ico", (i, dummy) => {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.2;
    dummy.position.set(Math.cos(a) * radius * 0.42, h * 0.18, Math.sin(a) * radius * 0.42);
    dummy.scale.set(radius * 0.4, h * 0.28, radius * 0.4);
  });
}

function buildPerennialClump(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addBlob(ctx, ctx.leafMat, radius * 0.92, h * 0.34, radius * 0.92, 0, h * 0.22, 0, "ico");
  addFoliageInstances(ctx, 4, "ico", (i, dummy) => {
    const a = (i / 4) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius * 0.35, h * 0.2, Math.sin(a) * radius * 0.35);
    dummy.scale.set(radius * 0.4, h * 0.22, radius * 0.4);
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.18;
    const spike = new Mesh(new ConeGeometry(0.07, h * 0.48, 6), ctx.accentMat);
    spike.position.set(Math.cos(a) * radius * 0.28, h * 0.55, Math.sin(a) * radius * 0.28);
    mark(spike, false);
    ctx.g.add(spike);
  }
}

function buildEdibleBush(ctx: BuildCtx) {
  const { h, radius } = ctx;
  addTrunk(ctx, h * 0.16, radius * 0.035, radius * 0.065);
  addBlob(ctx, ctx.leafMat, radius * 0.92, h * 0.48, radius * 0.92, 0, h * 0.44, 0, "ico");
  addFoliageInstances(ctx, 5, "ico", (i, dummy) => {
    const a = (i / 5) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * radius * 0.42, h * 0.38, Math.sin(a) * radius * 0.42);
    dummy.scale.set(radius * 0.38, h * 0.28, radius * 0.38);
  });
  addAccents(ctx, 10, h * 0.32, h * 0.28, radius * 0.28, radius * 0.4, 0.09);
}

function buildVine(ctx: BuildCtx) {
  const { h, radius, rng } = ctx;
  addBlob(ctx, ctx.leafMat, radius, h * 0.22, radius * 0.48, 0, h * 0.18, 0, "ico");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addLimb(ctx, Math.cos(a) * radius * 0.18, h * 0.12, Math.sin(a) * radius * 0.18, radius * 0.72, 0.045, 0.02, Math.PI / 2.3, a);
    const fruit = new Mesh(new SphereGeometry(0.12, 6, 5), ctx.accentMat);
    fruit.position.set(Math.cos(a) * radius * 0.58, h * (0.14 + rng() * 0.1), Math.sin(a) * radius * 0.58);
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

/** Procedural (non-billboard) mesh — also used when billboard PNG candidates all fail. */
export function buildProceduralPlantMesh(
  plant: Plant,
  palette: PreviewPalette,
  overlay: boolean,
  selected: boolean,
): Group {
  const g = new Group();
  const h = plant.heightFt;
  const radius = plant.spreadFt / 2;
  const archetype = plantArchetype(plant);
  const foliage = foliageFor(archetype, plant, palette);
  const maps = mapsForPlant(plant.id, foliage);
  const trunkMat = overlayMat(new Color(0x5c4033).lerp(hexToColor(palette.ink), 0.2), overlay, {
    map: maps.bark,
    roughness: 0.94,
    envMapIntensity: 0.18,
  });
  trunkMat.normalMap = maps.barkNormal;
  trunkMat.normalScale = new Vector2(0.9, 0.9);
  trunkMat.userData.plantRole = "trunk";
  const leafMat = overlayMat(foliage, overlay, {
    map: maps.foliage,
    roughness: archetype === "round-magnolia" ? 0.36 : 0.44,
    metalness: archetype === "round-magnolia" ? 0.05 : 0,
    envMapIntensity: archetype === "round-magnolia" ? 0.82 : 0.78,
    side: DoubleSide,
    emissive: selected ? hexToColor(palette.moss) : foliage.clone().multiplyScalar(0.04),
    emissiveIntensity: selected ? 0.08 : 0.06,
  });
  leafMat.normalMap = maps.foliageNormal;
  leafMat.normalScale = new Vector2(0.6, 0.6);
  leafMat.userData.plantRole = "leaf";
  leafMat.userData.leafFillEmissive = foliage.clone().multiplyScalar(0.04);
  leafMat.userData.leafFillIntensity = 0.06;
  const leafShadeMat = overlayMat(foliage.clone().multiplyScalar(0.72), overlay, {
    map: maps.foliage,
    roughness: 0.56,
    metalness: 0,
    envMapIntensity: 0.42,
    side: DoubleSide,
    emissive: foliage.clone().multiplyScalar(0.025),
    emissiveIntensity: selected ? 0.06 : 0.04,
  });
  leafShadeMat.userData.plantRole = "leaf";
  leafShadeMat.userData.leafFillEmissive = foliage.clone().multiplyScalar(0.025);
  leafShadeMat.userData.leafFillIntensity = 0.04;
  const accent =
    archetype === "fruit-tree" || archetype === "edible-bush" || archetype === "vine"
      ? fruitColor(plant)
      : flowerColor(plant);
  const accentMat = overlayMat(accent, overlay, {
    roughness: 0.4,
    metalness: 0.04,
    envMapIntensity: 0.45,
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
    leafShadeMat,
    accentMat,
  };
  addGroundShadow(ctx);
  buildArchetype(archetype, ctx);
  g.rotation.y = (hashId(plant.id) / 4294967296) * Math.PI * 2;
  return g;
}

export function buildPlantMesh(
  plant: Plant,
  palette: PreviewPalette,
  overlay: boolean,
  selected: boolean,
): Group {
  const group = plantUsesBillboard(plant)
    ? buildBillboardPlantMesh(plant, {
        overlay,
        selected,
        palette,
        buildFallback: () => buildProceduralPlantMesh(plant, palette, overlay, selected),
      })
    : buildProceduralPlantMesh(plant, palette, overlay, selected);
  // Small plants do not need to enter the shadow map; their contact shadow blob carries them.
  if (plant.heightFt < 2 || plant.spreadFt < 2) {
    group.traverse((node) => {
      node.castShadow = false;
    });
  }
  return group;
}
