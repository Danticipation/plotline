import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PMREMGenerator,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
} from "three";
import { getPlant } from "@/lib/plants";
import { isBuildingKind, isNoPlantSpotKind, type Lot, PlantKind, Spot, SpotKind } from "@/lib/types";
import {
  hexToColor,
  makeAsphaltTexture,
  makeClapboardTexture,
  makeGrassAlbedoTexture,
  makeGrassBumpTexture,
  makePaverTexture,
  makeSkyGradientTexture,
  makeSoilTexture,
  tileTexture,
} from "@/lib/yard-preview-textures";

const FT = 1;

/** Horizontal hardscape / lawn slabs — box is Y-up safe without mesh.rotation.x. */
const SLAB_THICKNESS_FT = 0.07;

/** Match scene.background / fog; used as WebGL clear when the canvas is opaque. */
export const YARD_PREVIEW_SKY = 0xd4e8f4;

const GROUND_MARGIN_N_FT = 3;
const GROUND_MARGIN_S_FT = 18;
const GROUND_MARGIN_SIDE_FT = 8;

export type YardPreviewPalette = {
  paper: string;
  paperDeep: string;
  ink: string;
  moss: string;
  mossDeep: string;
  clay: string;
  muted: string;
};

export type YardPreview3D = {
  scene: Scene;
  plantMeshes: Map<string, Mesh | Group>;
  rebuild: (lot: Lot, selectedId: string | null, live: { id: string; x: number; y: number } | null, overlay: boolean) => void;
  bindRenderer: (renderer: WebGLRenderer) => void;
  setOverlay: (overlay: boolean) => void;
  pickPlant: (ndcX: number, ndcY: number, camera: PerspectiveCamera) => string | null;
  worldFromScreen: (ndcX: number, ndcY: number, camera: PerspectiveCamera) => { x: number; y: number } | null;
  dispose: () => void;
};

function lotToWorld(x: number, y: number): Vector3 {
  return new Vector3(x * FT, 0, y * FT);
}

function spotMaterial(
  kind: SpotKind,
  palette: YardPreviewPalette,
  overlay: boolean,
): MeshStandardMaterial {
  const opaque = overlay ? 0.42 : 1;
  const base = (color: string, rough: number, metal = 0) =>
    new MeshStandardMaterial({
      color: hexToColor(color),
      roughness: rough,
      metalness: metal,
      transparent: overlay,
      opacity: opaque,
    });

  switch (kind) {
    case "lawn": {
      const map = makeGrassAlbedoTexture(palette.moss, palette.mossDeep);
      const bump = makeGrassBumpTexture();
      return new MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.08,
        color: hexToColor(palette.moss),
        roughness: 0.94,
        metalness: 0,
        envMapIntensity: 0.25,
        transparent: overlay,
        opacity: overlay ? 0.55 : 1,
      });
    }
    case "bed": {
      const map = makeSoilTexture(palette.clay, palette.paperDeep);
      return new MeshStandardMaterial({
        map,
        color: hexToColor(palette.clay).lerp(new Color(0x5c4033), 0.2),
        roughness: 0.96,
        metalness: 0,
        envMapIntensity: 0.15,
        transparent: overlay,
        opacity: overlay ? 0.5 : 1,
      });
    }
    case "patio": {
      const map = makePaverTexture(palette.paper, palette.muted);
      return new MeshStandardMaterial({
        map,
        color: hexToColor(palette.paperDeep),
        roughness: 0.62,
        metalness: 0.04,
        envMapIntensity: 0.35,
        transparent: overlay,
        opacity: overlay ? 0.48 : 1,
      });
    }
    case "path": {
      const map = makePaverTexture(palette.paperDeep, palette.muted);
      tileTexture(map, 6, 6);
      return new MeshStandardMaterial({
        map,
        color: hexToColor(palette.paperDeep),
        roughness: 0.78,
        metalness: 0.03,
        envMapIntensity: 0.22,
        transparent: overlay,
        opacity: overlay ? 0.5 : 1,
      });
    }
    case "water":
      return new MeshStandardMaterial({
        color: new Color(0x3a7ca5),
        roughness: 0.08,
        metalness: 0.18,
        envMapIntensity: 1.1,
        transparent: true,
        opacity: overlay ? 0.45 : 0.82,
      });
    case "driveway": {
      const map = makeAsphaltTexture();
      return new MeshStandardMaterial({
        map,
        color: new Color(0x3b4048),
        roughness: 0.9,
        metalness: 0.06,
        envMapIntensity: 0.2,
        transparent: overlay,
        opacity: overlay ? 0.52 : 1,
      });
    }
    case "house":
    case "shop":
    case "shed":
      return base(palette.paper, 0.85, 0);
    default: {
      const _exhaustive: never = kind;
      return base(palette.paperDeep, 0.9, 0);
    }
  }
}

/** Visible wall height (ft) — plan footprint only; main house reads tallest on the lot. */
function houseWallHeightFt(spot: Spot): number {
  const span = Math.sqrt(spot.w * spot.h);
  return Math.min(16, Math.max(13, span * 0.28));
}

function shopWallHeightFt(): number {
  return 9.5;
}

function shedWallHeightFt(): number {
  return 6.5;
}

function houseRoofRiseFt(spot: Spot, wallH: number): number {
  const foot = Math.max(spot.w, spot.h);
  return Math.min(7, Math.max(4.5, foot * 0.14 + wallH * 0.12));
}

function addHouseMesh(
  parent: Object3D,
  spot: Spot,
  palette: YardPreviewPalette,
  overlay: boolean,
  pos: Vector3,
) {
  const wallH = houseWallHeightFt(spot);
  const roofRise = houseRoofRiseFt(spot, wallH);
  const g = new Group();
  g.position.copy(pos);
  g.userData.spotKind = spot.kind;
  g.userData.spotId = spot.id;
  const w = spot.w * FT;
  const d = spot.h * FT;
  const siding = new MeshStandardMaterial({
    map: makeClapboardTexture(palette.paper, palette.paperDeep),
    color: hexToColor(palette.paper),
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.3,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });
  const roofMat = new MeshStandardMaterial({
    color: hexToColor(palette.ink).lerp(hexToColor(palette.mossDeep), 0.45),
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.4,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });

  const foundation = new Mesh(
    new BoxGeometry(w + 0.2, 0.45, d + 0.2),
    new MeshStandardMaterial({
      color: hexToColor(palette.muted).lerp(hexToColor(palette.paperDeep), 0.4),
      roughness: 0.95,
      transparent: overlay,
      opacity: overlay ? 0.5 : 1,
    }),
  );
  foundation.position.y = 0.22;
  foundation.receiveShadow = true;
  g.add(foundation);

  const wall = new Mesh(new BoxGeometry(w, wallH, d), siding);
  wall.position.y = wallH / 2 + 0.45;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const hipSpan = Math.max(w, d) * 0.54;
  const hipRoof = new Mesh(new CylinderGeometry(0, hipSpan, roofRise, 4, 1), roofMat);
  hipRoof.rotation.y = Math.PI / 4;
  hipRoof.position.set(0, wallH + roofRise / 2 + 0.45, 0);
  hipRoof.castShadow = true;
  g.add(hipRoof);

  const winMat = new MeshStandardMaterial({
    color: new Color(0x9ec5e8),
    roughness: 0.18,
    metalness: 0.12,
    emissive: new Color(0x2a5570),
    emissiveIntensity: 0.18,
    transparent: overlay,
    opacity: overlay ? 0.45 : 0.92,
  });
  const winW = w * 0.16;
  const winH = wallH * 0.26;
  for (const [xOff, yOff] of [
    [-w * 0.22, wallH * 0.08],
    [w * 0.22, wallH * 0.08],
    [0, wallH * 0.12],
  ] as const) {
    const win = new Mesh(new BoxGeometry(winW, winH, 0.12), winMat);
    win.position.set(xOff, wallH * 0.52 + yOff + 0.45, d / 2 + 0.06);
    g.add(win);
  }

  parent.add(g);
}

function addShopMesh(
  parent: Object3D,
  spot: Spot,
  palette: YardPreviewPalette,
  overlay: boolean,
  pos: Vector3,
) {
  const wallH = shopWallHeightFt();
  const roofH = 2.2;
  const g = new Group();
  g.position.copy(pos);
  g.userData.spotKind = spot.kind;
  g.userData.spotId = spot.id;
  const w = spot.w * FT;
  const d = spot.h * FT;
  const wallMat = new MeshStandardMaterial({
    color: hexToColor(palette.muted).lerp(hexToColor(palette.ink), 0.25),
    roughness: 0.9,
    metalness: 0.04,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });
  const roofMat = new MeshStandardMaterial({
    color: hexToColor(palette.ink).lerp(hexToColor(palette.paperDeep), 0.2),
    roughness: 0.85,
    metalness: 0.08,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });

  const foundation = new Mesh(
    new BoxGeometry(w + 0.35, 0.5, d + 0.35),
    new MeshStandardMaterial({
      color: hexToColor(palette.paperDeep),
      roughness: 0.95,
      transparent: overlay,
      opacity: overlay ? 0.5 : 1,
    }),
  );
  foundation.position.y = 0.25;
  foundation.receiveShadow = true;
  g.add(foundation);

  const wall = new Mesh(new BoxGeometry(w, wallH, d), wallMat);
  wall.name = "shop-wall";
  wall.position.y = wallH / 2 + 0.5;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const roof = new Mesh(new BoxGeometry(w * 1.02, roofH, d * 1.04), roofMat);
  roof.name = "shop-roof";
  roof.position.y = wallH + roofH / 2 + 0.5;
  roof.castShadow = true;
  g.add(roof);

  parent.add(g);
}

function addShedMesh(
  parent: Object3D,
  spot: Spot,
  palette: YardPreviewPalette,
  overlay: boolean,
  pos: Vector3,
) {
  const wallH = shedWallHeightFt();
  const g = new Group();
  g.position.copy(pos);
  g.userData.spotKind = spot.kind;
  g.userData.spotId = spot.id;
  const w = spot.w * FT;
  const d = spot.h * FT;
  const wallMat = new MeshStandardMaterial({
    color: hexToColor(palette.paper).lerp(hexToColor(palette.paperDeep), 0.35),
    roughness: 0.88,
    metalness: 0.02,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });
  const roofMat = new MeshStandardMaterial({
    color: hexToColor(palette.paperDeep),
    roughness: 0.82,
    metalness: 0.05,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });

  const wall = new Mesh(new BoxGeometry(w, wallH, d), wallMat);
  wall.position.y = wallH / 2 + 0.15;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const roof = new Mesh(new BoxGeometry(w * 1.05, 0.35, d * 1.08), roofMat);
  roof.position.y = wallH + 0.32;
  roof.castShadow = true;
  g.add(roof);

  parent.add(g);
}

function pavedLiftY(kind: SpotKind): number {
  if (kind === "water") return 0.028;
  if (kind === "driveway" || kind === "path" || kind === "patio") return 0.012;
  return 0.035;
}

function addFlatSpotMesh(
  parent: Object3D,
  spot: Spot,
  palette: YardPreviewPalette,
  overlay: boolean,
  pos: Vector3,
) {
  const w = spot.w * FT;
  const d = spot.h * FT;
  const lift = pavedLiftY(spot.kind);
  const mesh = new Mesh(
    new BoxGeometry(w, SLAB_THICKNESS_FT, d),
    spotMaterial(spot.kind, palette, overlay),
  );
  mesh.position.set(pos.x, SLAB_THICKNESS_FT / 2 + lift, pos.z);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = spot.kind === "driveway" || spot.kind === "path" ? 3 : 2;
  mesh.name = `slab-${spot.id}`;
  mesh.userData.spotKind = spot.kind;
  mesh.userData.spotId = spot.id;
  parent.add(mesh);
}

function addSpotMesh(parent: Object3D, spot: Spot, palette: YardPreviewPalette, overlay: boolean) {
  const cx = spot.x + spot.w / 2;
  const cz = spot.y + spot.h / 2;
  const pos = lotToWorld(cx, cz);

  if (spot.kind === "house") {
    addHouseMesh(parent, spot, palette, overlay, pos);
    return;
  }
  if (spot.kind === "shop") {
    addShopMesh(parent, spot, palette, overlay, pos);
    return;
  }
  if (spot.kind === "shed") {
    addShedMesh(parent, spot, palette, overlay, pos);
    return;
  }

  addFlatSpotMesh(parent, spot, palette, overlay, pos);
}

function plantFoliageColor(kind: PlantKind, palette: YardPreviewPalette): Color {
  const moss = hexToColor(palette.moss);
  const deep = hexToColor(palette.mossDeep);
  if (kind === "evergreen") return deep.clone().lerp(moss, 0.55);
  if (kind === "grass" || kind === "ground") return moss.clone().lerp(new Color(0x6faa58), 0.35);
  if (kind === "edible") return moss.clone().lerp(new Color(0x7a9c38), 0.3);
  return moss.clone().lerp(deep, 0.15);
}

function buildPlant(
  kind: PlantKind,
  heightFt: number,
  spreadFt: number,
  palette: YardPreviewPalette,
  overlay: boolean,
  selected: boolean,
): Group {
  const g = new Group();
  const h = heightFt * FT;
  /** Catalog spreadFt is full width (same as plan top-down); radius is half. */
  const spread = spreadFt * FT;
  const radius = spread / 2;
  const foliage = plantFoliageColor(kind, palette);
  const trunkMat = new MeshStandardMaterial({
    color: new Color(0x5c4033).lerp(hexToColor(palette.ink), 0.25),
    roughness: 0.92,
    transparent: overlay,
    opacity: overlay ? 0.65 : 1,
  });
  const leafMat = new MeshStandardMaterial({
    color: foliage,
    roughness: 0.78,
    metalness: 0,
    envMapIntensity: 0.35,
    transparent: overlay,
    opacity: overlay ? 0.72 : 1,
    emissive: selected ? hexToColor(palette.moss) : new Color(0x0c1a10),
    emissiveIntensity: selected ? 0.18 : 0.02,
  });

  const addCanopyBlob = (rx: number, ry: number, rz: number, px: number, py: number, pz: number) => {
    const blob = new Mesh(new IcosahedronGeometry(1, 1), leafMat);
    blob.scale.set(rx, ry, rz);
    blob.position.set(px, py, pz);
    blob.castShadow = true;
    blob.receiveShadow = true;
    g.add(blob);
  };

  if (kind === "evergreen") {
    const layers = 4;
    for (let i = 0; i < layers; i++) {
      const t = i / layers;
      const layerRadius = radius * (1 - t * 0.22);
      const cone = new Mesh(new ConeGeometry(layerRadius, h * (0.36 - t * 0.06), 12), leafMat);
      cone.position.y = h * (0.22 + t * 0.2);
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
    const trunk = new Mesh(new CylinderGeometry(radius * 0.08, radius * 0.14, h * 0.22, 10), trunkMat);
    trunk.position.y = h * 0.11;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);
  } else if (kind === "grass") {
    const tufts = Math.min(16, Math.max(6, Math.floor(radius * 2)));
    for (let i = 0; i < tufts; i++) {
      const a = (i / tufts) * Math.PI * 2;
      const r = radius * (0.24 + (i % 3) * 0.16);
      const blade = new Mesh(new BoxGeometry(0.05, h * 0.9, 0.03), leafMat);
      blade.position.set(Math.cos(a) * r, h * 0.45, Math.sin(a) * r);
      blade.rotation.set((Math.random() - 0.5) * 0.3, a, (Math.random() - 0.5) * 0.25);
      blade.castShadow = true;
      blade.receiveShadow = true;
      g.add(blade);
    }
    addCanopyBlob(radius * 0.7, h * 0.2, radius * 0.7, 0, h * 0.15, 0);
  } else if (kind === "ground" || kind === "shrub" || kind === "perennial" || kind === "edible") {
    const mounds = 3;
    for (let i = 0; i < mounds; i++) {
      const a = (i / mounds) * Math.PI * 2;
      const r = radius * 0.36;
      addCanopyBlob(radius * 0.84, Math.max(h * 0.55, radius * 0.44), radius * 0.84, Math.cos(a) * r, h * 0.38, Math.sin(a) * r);
    }
    addCanopyBlob(radius, h * 0.45, radius, 0, h * 0.32, 0);
  } else {
    const trunkH = h * 0.42;
    const trunk = new Mesh(new CylinderGeometry(radius * 0.11, radius * 0.2, trunkH, 12), trunkMat);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);
    addCanopyBlob(radius * 1.04, h * 0.38, radius * 1.04, 0, trunkH + h * 0.22, 0);
    addCanopyBlob(radius * 0.68, h * 0.28, radius * 0.68, -radius * 0.4, trunkH + h * 0.16, radius * 0.16);
    addCanopyBlob(radius * 0.6, h * 0.24, radius * 0.6, radius * 0.32, trunkH + h * 0.14, -radius * 0.2);
    const lower = new Mesh(new IcosahedronGeometry(radius * 0.56, 1), leafMat);
    lower.scale.y = 0.65;
    lower.position.set(radius * 0.24, trunkH + h * 0.08, 0);
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);
  }

  return g;
}

function setSkyBackground(scene: Scene, disposables: (() => void)[]) {
  const tex = makeSkyGradientTexture();
  disposables.push(() => tex.dispose());
  scene.background = tex;
}

function mulberry32(seed: number) {
  return function rng() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hardscapeKey(lot: Lot, overlay: boolean): string {
  const spots = lot.spots.map((s) => `${s.id}:${s.kind}:${s.x}:${s.y}:${s.w}:${s.h}`).join(";");
  return `${overlay ? 1 : 0}|${lot.widthFt}x${lot.depthFt}|${spots}`;
}

function plantsKey(lot: Lot, selectedId: string | null, overlay: boolean): string {
  return `${overlay ? 1 : 0}|${selectedId ?? ""}|${lot.placed.map((p) => `${p.id}:${p.plantId}`).join(",")}`;
}

function pointInSpot(x: number, z: number, spot: Spot): boolean {
  return x >= spot.x && x <= spot.x + spot.w && z >= spot.y && z <= spot.y + spot.h;
}

function addInstancedLawnGrass(
  parent: Object3D,
  lot: Lot,
  palette: YardPreviewPalette,
  overlay: boolean,
) {
  if (overlay) return;
  const rng = mulberry32(Math.floor(lot.widthFt * 1009 + lot.depthFt * 9176));
  const dummy = new Object3D();
  const samples: { x: number; z: number; h: number; s: number; rot: number }[] = [];
  const max = 1200;

  const blockedByHardscape = (x: number, z: number) => {
    for (const spot of lot.spots) {
      if (!pointInSpot(x, z, spot)) continue;
      if (isNoPlantSpotKind(spot.kind)) return true;
      if (spot.kind === "bed" && rng() > 0.12) return true;
    }
    return false;
  };

  const trySample = (x: number, z: number, density: number, height: number) => {
    if (rng() > density) return;
    if (blockedByHardscape(x, z)) return;
    samples.push({
      x,
      z,
      h: height * (0.75 + rng() * 0.55),
      s: 0.7 + rng() * 0.7,
      rot: rng() * Math.PI * 2,
    });
  };

  for (const spot of lot.spots) {
    if (spot.kind !== "lawn") continue;
    const step = 1.05;
    for (let x = spot.x + 0.4; x < spot.x + spot.w - 0.35; x += step) {
      for (let z = spot.y + 0.4; z < spot.y + spot.h - 0.35; z += step) {
        trySample(x + (rng() - 0.5) * 0.7, z + (rng() - 0.5) * 0.7, 0.92, 0.38);
      }
    }
  }

  const stepOpen = 1.7;
  for (let x = -2; x < lot.widthFt + 6; x += stepOpen) {
    for (let z = -2; z < lot.depthFt + 14; z += stepOpen) {
      trySample(x + (rng() - 0.5), z + (rng() - 0.5), 0.55, 0.28);
    }
  }

  if (samples.length === 0) return;
  if (samples.length > max) {
    for (let i = samples.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const a = samples[i]!;
      samples[i] = samples[j]!;
      samples[j] = a;
    }
    samples.length = max;
  }

  const geo = new ConeGeometry(0.07, 1, 5);
  geo.translate(0, 0.5, 0);
  const mat = new MeshStandardMaterial({
    color: hexToColor(palette.moss).lerp(hexToColor(palette.mossDeep), 0.25),
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.2,
  });
  const mesh = new InstancedMesh(geo, mat, samples.length);
  mesh.name = "lawn-blades";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    dummy.position.set(s.x * FT, 0.06, s.z * FT);
    dummy.rotation.set((rng() - 0.5) * 0.25, s.rot, (rng() - 0.5) * 0.2);
    dummy.scale.set(s.s, s.h, s.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
}

export function createYardPreview3D(palette: YardPreviewPalette): YardPreview3D {
  const scene = new Scene();

  const content = new Group();
  content.name = "yard-content";
  scene.add(content);
  const hardscape = new Group();
  hardscape.name = "yard-hardscape";
  const plantsRoot = new Group();
  plantsRoot.name = "yard-plants";
  content.add(hardscape);
  content.add(plantsRoot);

  const plantMeshes = new Map<string, Mesh | Group>();
  const disposables: (() => void)[] = [];
  setSkyBackground(scene, disposables);
  let lastHardscapeKey = "";
  let lastPlantsKey = "";

  const hemi = new HemisphereLight(0xcfe4f6, 0x5d7348, 0.42);
  scene.add(hemi);
  const ambient = new AmbientLight(0xfff3e4, 0.1);
  scene.add(ambient);
  const fill = new DirectionalLight(0xb7cce0, 0.28);
  fill.position.set(-18, 16, -8);
  scene.add(fill);
  const sun = new DirectionalLight(0xfff1d2, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2;
  sun.shadow.camera.near = 1;
  scene.add(sun);
  scene.add(sun.target);

  function clearGroup(group: Group) {
    while (group.children.length) {
      const child = group.children[0];
      group.remove(child);
      disposeObject(child);
    }
  }

  function disposeObject(obj: Object3D) {
    obj.traverse((node: Object3D) => {
      if (node instanceof InstancedMesh) {
        node.geometry?.dispose();
        const mat = node.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
        return;
      }
      if (node instanceof Mesh) {
        node.geometry?.dispose();
        const mat = node.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ("map" in m && m.map) m.map.dispose();
            if ("bumpMap" in m && m.bumpMap) m.bumpMap.dispose();
            m.dispose();
          });
        } else if (mat) {
          if ("map" in mat && mat.map) mat.map.dispose();
          if ("bumpMap" in mat && mat.bumpMap) mat.bumpMap.dispose();
          mat.dispose();
        }
      }
    });
  }

  function aimSun(lot: Lot) {
    const lotW = lot.widthFt * FT;
    const lotD = lot.depthFt * FT;
    const span = Math.max(lotW, lotD);
    sun.position.set(lotW * 0.22, Math.max(28, span * 0.95), lotD + Math.max(18, lotD * 0.28));
    sun.target.position.set(lotW / 2, 0, lotD * 0.42);
    sun.target.updateMatrixWorld();
    const cam = sun.shadow.camera;
    const range = span * 0.72 + 14;
    cam.left = -range;
    cam.right = range;
    cam.top = range;
    cam.bottom = -range;
    cam.far = Math.max(140, span * 3.4);
    cam.updateProjectionMatrix();
  }

  function rebuildHardscape(lot: Lot, live: { id: string; x: number; y: number } | null, overlay: boolean) {
    clearGroup(hardscape);

    const lotW = lot.widthFt * FT;
    const lotD = lot.depthFt * FT;
    const marginN = GROUND_MARGIN_N_FT;
    const marginS = Math.min(southApronDepthFt(lot, live, 4 / 3), lot.depthFt * 0.08 + 12) * FT;
    const marginSide = GROUND_MARGIN_SIDE_FT;
    const groundW = lotW + marginSide * 2;
    const groundD = lotD + marginN + marginS;
    const groundCx = lotW / 2;
    const groundCz = (lotD + marginS - marginN) / 2;

    const dirt = new Mesh(
      new BoxGeometry(groundW + 1.2, 0.22, groundD + 1.2),
      new MeshStandardMaterial({
        map: makeSoilTexture(palette.clay, palette.paperDeep),
        color: hexToColor(palette.clay).lerp(new Color(0x4a3728), 0.35),
        roughness: 0.97,
        metalness: 0,
        envMapIntensity: 0.12,
        transparent: overlay,
        opacity: overlay ? 0.4 : 1,
      }),
    );
    dirt.position.set(groundCx, -0.06, groundCz);
    dirt.receiveShadow = true;
    hardscape.add(dirt);

    const grassMap = makeGrassAlbedoTexture(palette.moss, palette.mossDeep);
    const grassBump = makeGrassBumpTexture();
    tileTexture(grassMap, Math.max(6, lot.widthFt / 8), Math.max(6, lot.depthFt / 8));
    tileTexture(grassBump, Math.max(6, lot.widthFt / 8), Math.max(6, lot.depthFt / 8));
    const groundThickness = 0.1;
    const ground = new Mesh(
      new BoxGeometry(groundW, groundThickness, groundD),
      new MeshStandardMaterial({
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.12,
        color: hexToColor(palette.moss),
        roughness: 0.93,
        metalness: 0,
        envMapIntensity: 0.22,
        transparent: overlay,
        opacity: overlay ? 0.42 : 1,
      }),
    );
    ground.name = "yard-ground";
    ground.position.set(groundCx, groundThickness / 2, groundCz);
    ground.receiveShadow = true;
    hardscape.add(ground);

    aimSun(lot);
    const fogFar = Math.max(lotW, lotD) * 3.4;
    scene.fog = new Fog(YARD_PREVIEW_SKY, fogFar * 0.55, fogFar);

    const spots = [...lot.spots].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
    for (const spot of spots) {
      addSpotMesh(hardscape, spot, palette, overlay);
    }
    addInstancedLawnGrass(hardscape, lot, palette, overlay);
  }

  function rebuildPlants(lot: Lot, selectedId: string | null, live: { id: string; x: number; y: number } | null, overlay: boolean) {
    clearGroup(plantsRoot);
    plantMeshes.clear();

    const plants = lot.placed
      .map((placed) => {
        const plant = getPlant(placed.plantId);
        const pos = live?.id === placed.id ? live : placed;
        return plant ? { placed, plant, pos } : null;
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .sort((a, b) => a.pos.y - b.pos.y);

    for (const row of plants) {
      const group = buildPlant(row.plant.kind, row.plant.heightFt, row.plant.spreadFt, palette, overlay, row.placed.id === selectedId);
      group.position.copy(lotToWorld(row.pos.x, row.pos.y));
      group.userData.placedId = row.placed.id;
      group.traverse((node: Object3D) => {
        node.userData.placedId = row.placed.id;
      });
      plantsRoot.add(group);
      plantMeshes.set(row.placed.id, group);
    }
  }

  function rebuild(lot: Lot, selectedId: string | null, live: { id: string; x: number; y: number } | null, overlay: boolean) {
    const nextHardscape = hardscapeKey(lot, overlay);
    if (nextHardscape !== lastHardscapeKey) {
      rebuildHardscape(lot, live, overlay);
      lastHardscapeKey = nextHardscape;
    }

    const nextPlants = plantsKey(lot, selectedId, overlay);
    if (nextPlants !== lastPlantsKey) {
      rebuildPlants(lot, selectedId, live, overlay);
      lastPlantsKey = nextPlants;
    }

    for (const placed of lot.placed) {
      const mesh = plantMeshes.get(placed.id);
      if (!mesh) continue;
      const pos = live?.id === placed.id ? live : placed;
      mesh.position.copy(lotToWorld(pos.x, pos.y));
    }
  }

  function bindRenderer(renderer: WebGLRenderer) {
    const pmrem = new PMREMGenerator(renderer);
    const envScene = new Scene();
    envScene.background = new Color(0xc5dff0);
    envScene.add(new HemisphereLight(0xd8ecff, 0x4e6a3c, 1.15));
    const rt = pmrem.fromScene(envScene, 0.04, 0.1, 80);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.38;
    disposables.push(() => {
      rt.dispose();
      scene.environment = null;
    });
    pmrem.dispose();
  }

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const planeNormal = new Vector3(0, 1, 0);
  const planePoint = new Vector3(0, 0, 0);

  function pickPlant(ndcX: number, ndcY: number, camera: PerspectiveCamera): string | null {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...plantMeshes.values()], true);
    for (const hit of hits) {
      let obj: Object3D | null = hit.object;
      while (obj) {
        const id = obj.userData.placedId as string | undefined;
        if (id) return id;
        obj = obj.parent;
      }
    }
    return null;
  }

  function worldFromScreen(ndcX: number, ndcY: number, camera: PerspectiveCamera) {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    const hit = new Vector3();
    const denom = planeNormal.dot(raycaster.ray.direction);
    if (Math.abs(denom) < 1e-6) return null;
    const t = new Vector3().copy(planePoint).sub(raycaster.ray.origin).dot(planeNormal) / denom;
    if (t < 0) return null;
    hit.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, t);
    return { x: hit.x / FT, y: hit.z / FT };
  }

  function setOverlay(_overlay: boolean) {
    /* overlay toggled via rebuild */
  }

  function dispose() {
    clearGroup(hardscape);
    clearGroup(plantsRoot);
    plantMeshes.clear();
    lastHardscapeKey = "";
    lastPlantsKey = "";
    disposables.forEach((fn) => fn());
    scene.fog = null;
  }

  return { scene, plantMeshes, rebuild, bindRenderer, setOverlay, pickPlant, worldFromScreen, dispose };
}

type PlantFootprint = { x: number; y: number; radius: number; heightFt: number };

function plantFootprints(lot: Lot, live: { id: string; x: number; y: number } | null): PlantFootprint[] {
  const rows: PlantFootprint[] = [];
  for (const placed of lot.placed) {
    const plant = getPlant(placed.plantId);
    if (!plant) continue;
    const pos = live?.id === placed.id ? live : placed;
    rows.push({
      x: pos.x,
      y: pos.y,
      radius: plant.spreadFt / 2,
      heightFt: plant.heightFt,
    });
  }
  return rows.sort((a, b) => b.y - a.y);
}

const PLANT_COLLISION_MARGIN_FT = 1.25;
const STRUCTURE_COLLISION_MARGIN_FT = 1.5;
const MIN_SOUTH_APRON_FT = 2.5;
const SOUTH_CLEARANCE_MIN_FT = 10;
const SOUTH_CLEARANCE_STEP_FT = 2;
const SOUTH_CLEARANCE_MAX_FT = 96;
const SOUTH_EYE_Y_MIN_FT = 12;
const SOUTH_EYE_Y_MAX_FT = 20;

type StructureFootprint = {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  heightFt: number;
};

function buildingWallHeightFt(kind: Spot["kind"], spot: Spot): number {
  if (kind === "shop") {
    const wallH = shopWallHeightFt();
    return wallH + 2.2 + 0.75;
  }
  if (kind === "shed") {
    return shedWallHeightFt() + 0.5;
  }
  const wallH = houseWallHeightFt(spot);
  const roofRise = houseRoofRiseFt(spot, wallH);
  return wallH + roofRise + 0.65;
}

function structureFootprints(lot: Lot): StructureFootprint[] {
  return lot.spots
    .filter((s) => isBuildingKind(s.kind))
    .map((s) => ({
      xMin: s.x - STRUCTURE_COLLISION_MARGIN_FT,
      xMax: s.x + s.w + STRUCTURE_COLLISION_MARGIN_FT,
      zMin: s.y - STRUCTURE_COLLISION_MARGIN_FT,
      zMax: s.y + s.h + STRUCTURE_COLLISION_MARGIN_FT,
      heightFt: buildingWallHeightFt(s.kind, s),
    }));
}

/** Southern extent (plan y, ft) of every meshed surface that can overlap a south-edge camera. */
function southernmostExtentFt(
  lot: Lot,
  plants: PlantFootprint[],
  structures: StructureFootprint[],
): number {
  let south = lot.depthFt;
  for (const s of structures) {
    south = Math.max(south, s.zMax - STRUCTURE_COLLISION_MARGIN_FT);
  }
  for (const p of plants) {
    south = Math.max(south, p.y + p.radius);
  }
  for (const spot of lot.spots) {
    if (
      spot.kind === "path" ||
      spot.kind === "driveway" ||
      spot.kind === "bed" ||
      spot.kind === "patio" ||
      spot.kind === "lawn"
    ) {
      south = Math.max(south, spot.y + spot.h);
    }
  }
  return south;
}

function eyeInsideStructure(
  camX: number,
  eyeY: number,
  camZ: number,
  box: StructureFootprint,
): boolean {
  return (
    camX >= box.xMin &&
    camX <= box.xMax &&
    camZ >= box.zMin &&
    camZ <= box.zMax &&
    eyeY <= box.heightFt
  );
}

/** Vertical cylinder at trunk — matches catalog spread as ground radius. */
function eyeInsidePlant(
  camX: number,
  eyeY: number,
  camZ: number,
  plant: PlantFootprint,
  margin = PLANT_COLLISION_MARGIN_FT,
): boolean {
  const horiz = Math.hypot(camX - plant.x, camZ - plant.y);
  const canopyTop = plant.heightFt * 1.06 + margin;
  return horiz < plant.radius + margin && eyeY <= canopyTop;
}

function eyeBlocked(
  camX: number,
  eyeY: number,
  camZ: number,
  plants: PlantFootprint[],
  structures: StructureFootprint[],
): boolean {
  if (structures.some((s) => eyeInsideStructure(camX, eyeY, camZ, s))) return true;
  if (plants.some((p) => eyeInsidePlant(camX, eyeY, camZ, p))) return true;
  return false;
}

const VIEW_CORRIDOR_SAMPLES_FT = [8, 14, 22, 34];
const VIEW_CORRIDOR_LATERAL_FT = [0, -8, 8, -16, 16];

/** Extra south stand-off when a shop/driveway hugs the south edge (avoids wall/roof filling the lens). */
function minSouthClearanceFt(lot: Lot): number {
  let min = SOUTH_CLEARANCE_MIN_FT;
  const southBand = lot.depthFt * 0.22;
  for (const spot of lot.spots) {
    const southEdge = spot.y + spot.h;
    if (southEdge < lot.depthFt - southBand) continue;
    const span = Math.max(spot.w, spot.h);
    switch (spot.kind) {
      case "shop":
        min = Math.max(min, 16 + spot.w * 0.22);
        break;
      case "shed":
        min = Math.max(min, 12 + span * 0.18);
        break;
      case "house":
        min = Math.max(min, 10 + spot.w * 0.08);
        break;
      case "driveway":
      case "patio":
      case "path":
        min = Math.max(min, 8 + span * 0.12);
        break;
      default:
        break;
    }
  }
  return min;
}

function viewCorridorBlockedAt(
  camX: number,
  eyeY: number,
  camZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  plants: PlantFootprint[],
  structures: StructureFootprint[],
): boolean {
  const dx = targetX - camX;
  const dy = targetY - eyeY;
  const dz = targetZ - camZ;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-3) return false;
  for (const dist of VIEW_CORRIDOR_SAMPLES_FT) {
    if (dist >= len) break;
    const t = dist / len;
    if (
      eyeBlocked(camX + dx * t, eyeY + dy * t, camZ + dz * t, plants, structures)
    ) {
      return true;
    }
  }
  return false;
}

/** True when a point along the look ray sits inside structure or plant canopy at eye height. */
function viewCorridorBlocked(
  camX: number,
  eyeY: number,
  camZ: number,
  targetX: number,
  targetY: number,
  targetZ: number,
  plants: PlantFootprint[],
  structures: StructureFootprint[],
): boolean {
  for (const ox of VIEW_CORRIDOR_LATERAL_FT) {
    if (
      viewCorridorBlockedAt(
        camX + ox,
        eyeY,
        camZ,
        targetX,
        targetY,
        targetZ,
        plants,
        structures,
      )
    ) {
      return true;
    }
  }
  return false;
}

function southEdgeEyeHeightFt(lotDepthFt: number): number {
  const scaled = 12 + Math.min(8, lotDepthFt * 0.022);
  return Math.min(SOUTH_EYE_Y_MAX_FT, Math.max(SOUTH_EYE_Y_MIN_FT, scaled));
}

export type SouthEdgeCamera = {
  position: Vector3;
  target: Vector3;
  fov: number;
  southClearanceFt: number;
};

export function southEdgeCameraPosition(
  lot: Lot,
  live: { id: string; x: number; y: number } | null = null,
  aspect = 4 / 3,
): SouthEdgeCamera {
  const lotW = lot.widthFt;
  const lotD = lot.depthFt;
  const plants = plantFootprints(lot, live);
  const structures = structureFootprints(lot);
  const southMostFt = southernmostExtentFt(lot, plants, structures);
  const eyeY = southEdgeEyeHeightFt(lotD);

  const targetX = lotW / 2;
  const targetZ = lotD * 0.36;

  const minClearanceFt = minSouthClearanceFt(lot);
  let camX = lotW / 2;
  let southClearanceFt = minClearanceFt;
  let camZ = southMostFt + southClearanceFt;

  const growSouthUntilClear = (x: number, startZ: number): { z: number; clearance: number } => {
    let clearance = startZ - southMostFt;
    let z = startZ;
    for (let step = 0; step < Math.ceil(SOUTH_CLEARANCE_MAX_FT / SOUTH_CLEARANCE_STEP_FT); step++) {
      if (!eyeBlocked(x, eyeY, z, plants, structures)) {
        return { z, clearance };
      }
      clearance += SOUTH_CLEARANCE_STEP_FT;
      z = southMostFt + clearance;
    }
    return { z, clearance };
  };

  ({ z: camZ, clearance: southClearanceFt } = growSouthUntilClear(camX, camZ));

  const targetY = eyeY * 0.22;
  while (
    viewCorridorBlocked(camX, eyeY, camZ, targetX, targetY, targetZ, plants, structures) &&
    southClearanceFt < SOUTH_CLEARANCE_MAX_FT
  ) {
    southClearanceFt += SOUTH_CLEARANCE_STEP_FT;
    camZ = southMostFt + southClearanceFt;
  }

  const xOffsets = [0, -8, 8, -14, 14, -20, 20, -26, 26];
  if (
    eyeBlocked(camX, eyeY, camZ, plants, structures) ||
    viewCorridorBlocked(camX, eyeY, camZ, targetX, targetY, targetZ, plants, structures)
  ) {
    let bestX = camX;
    let bestZ = camZ;
    let bestClearance = southClearanceFt;
    let bestScore = -1;
    for (const ox of xOffsets) {
      const tryX = Math.min(lotW - 1.5, Math.max(1.5, lotW / 2 + ox));
      const grown = growSouthUntilClear(tryX, southMostFt + minClearanceFt);
      if (
        eyeBlocked(tryX, eyeY, grown.z, plants, structures) ||
        viewCorridorBlocked(tryX, eyeY, grown.z, targetX, targetY, targetZ, plants, structures)
      ) {
        continue;
      }
      const minPlantGap = plants.reduce(
        (min, p) => Math.min(min, Math.hypot(tryX - p.x, grown.z - p.y) - p.radius),
        Number.POSITIVE_INFINITY,
      );
      const score = minPlantGap - Math.abs(ox) * 0.05 - grown.clearance * 0.02;
      if (score > bestScore) {
        bestScore = score;
        bestX = tryX;
        bestZ = grown.z;
        bestClearance = grown.clearance;
      }
    }
    camX = bestX;
    camZ = bestZ;
    southClearanceFt = bestClearance;
  }

  const structureHeights = structures.map((s) => s.heightFt);
  const maxHeight = Math.max(
    10,
  ...structureHeights,
    ...plants.map((p) => p.heightFt),
  );
  const viewDepth = Math.max(28, camZ - targetZ * 0.45);
  const needVFovDepth = (2 * Math.atan((lotD * 0.56) / viewDepth) * 180) / Math.PI;
  const needVFovHeight = (2 * Math.atan((maxHeight * 1.1) / viewDepth) * 180) / Math.PI;
  const needHFov = (2 * Math.atan((lotW * 0.56) / viewDepth) * 180) / Math.PI;
  const needHFovAsV = needHFov / aspect;
  const fov = Math.min(62, Math.max(44, Math.max(needVFovDepth, needVFovHeight, needHFovAsV)));

  const position = new Vector3(camX, eyeY, camZ);
  const target = new Vector3(targetX, eyeY * 0.22, targetZ);
  return { position, target, fov, southClearanceFt };
}

/** How far south of the lot edge (ft) the ground apron must extend for the south-edge camera. */
export function southApronDepthFt(
  lot: Lot,
  live: { id: string; x: number; y: number } | null = null,
  aspect = 4 / 3,
): number {
  const { position } = southEdgeCameraPosition(lot, live, aspect);
  return Math.max(MIN_SOUTH_APRON_FT, position.z - lot.depthFt + 8);
}

export function configureRenderer(renderer: WebGLRenderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(YARD_PREVIEW_SKY, 1);
}