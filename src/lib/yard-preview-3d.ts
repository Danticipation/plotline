import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
} from "three";
import { getPlant } from "@/lib/plants";
import { isBuildingKind, type Lot, PlantKind, Spot, SpotKind } from "@/lib/types";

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
  setOverlay: (overlay: boolean) => void;
  pickPlant: (ndcX: number, ndcY: number, camera: PerspectiveCamera) => string | null;
  worldFromScreen: (ndcX: number, ndcY: number, camera: PerspectiveCamera) => { x: number; y: number } | null;
  dispose: () => void;
};

function hexToColor(hex: string): Color {
  return new Color(hex);
}

function makeStripeTexture(
  base: string,
  stripe: string,
  size = 128,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new CanvasTexture(canvas);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = stripe;
  for (let i = 0; i < size; i += 14) {
    ctx.fillRect(0, i, size, 7);
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeSkyGradientTexture(size = 512): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new CanvasTexture(canvas);
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, "#8ec4e8");
  g.addColorStop(0.45, "#b8d9f2");
  g.addColorStop(1, "#e4f1f8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeNoiseTexture(
  base: string,
  accent: string,
  size = 128,
  grain = 22,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const tex = new CanvasTexture(canvas);
    return tex;
  }
  const [br, bg, bb] = hexToColor(base).toArray().map((v: number) => Math.round(v * 255));
  const [ar, ag, ab] = hexToColor(accent).toArray().map((v: number) => Math.round(v * 255));
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * grain;
    img.data[i] = Math.min(255, Math.max(0, br + n));
    img.data[i + 1] = Math.min(255, Math.max(0, bg + n * 0.9));
    img.data[i + 2] = Math.min(255, Math.max(0, bb + n * 0.7));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.5 + Math.random() * 2;
    ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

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
      const tex = makeNoiseTexture(palette.moss, palette.mossDeep);
      const moss = hexToColor(palette.moss);
      return new MeshStandardMaterial({
        map: tex,
        color: moss,
        emissive: moss.clone().multiplyScalar(0.32),
        emissiveIntensity: 0.16,
        roughness: 0.92,
        metalness: 0,
        transparent: overlay,
        opacity: overlay ? 0.55 : 0.98,
      });
    }
    case "bed": {
      const tex = makeNoiseTexture(palette.clay, palette.paperDeep, 96, 18);
      return new MeshStandardMaterial({
        map: tex,
        color: hexToColor(palette.clay),
        roughness: 0.95,
        transparent: overlay,
        opacity: overlay ? 0.5 : 0.95,
      });
    }
    case "patio": {
      const tex = makeNoiseTexture(palette.paperDeep, palette.muted, 96, 14);
      return new MeshStandardMaterial({
        map: tex,
        color: hexToColor(palette.paperDeep),
        roughness: 0.78,
        metalness: 0.05,
        transparent: overlay,
        opacity: overlay ? 0.48 : 0.98,
      });
    }
    case "path": {
      const tex = makeStripeTexture(palette.paperDeep, palette.muted);
      return new MeshStandardMaterial({
        map: tex,
        color: hexToColor(palette.paperDeep),
        roughness: 0.82,
        metalness: 0.02,
        transparent: overlay,
        opacity: overlay ? 0.5 : 0.96,
      });
    }
    case "water":
      return new MeshStandardMaterial({
        color: new Color(0x3a7ca5),
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: overlay ? 0.45 : 0.88,
      });
    case "driveway": {
      const tex = makeNoiseTexture("#3a3f45", "#2a2e32", 96, 10);
      return new MeshStandardMaterial({
        map: tex,
        color: new Color(0x3b4048),
        roughness: 0.88,
        metalness: 0.04,
        transparent: overlay,
        opacity: overlay ? 0.52 : 0.98,
      });
    }
    case "house":
    case "shop":
    case "shed":
      return base(palette.paper, 0.85, 0);
    default:
      return base(palette.paperDeep, 0.9, 0);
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
    color: hexToColor(palette.paper),
    roughness: 0.84,
    metalness: 0.02,
    transparent: overlay,
    opacity: overlay ? 0.55 : 1,
  });
  const roofMat = new MeshStandardMaterial({
    color: hexToColor(palette.ink).lerp(hexToColor(palette.mossDeep), 0.55),
    roughness: 0.78,
    metalness: 0.1,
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
    roughness: 0.86,
    metalness: 0,
    transparent: overlay,
    opacity: overlay ? 0.72 : 0.98,
    emissive: selected ? hexToColor(palette.moss).lerp(new Color(0x000000), 0.5) : new Color(0x1a3324),
    emissiveIntensity: selected ? 0.22 : 0.06,
  });

  const addCanopyBlob = (rx: number, ry: number, rz: number, px: number, py: number, pz: number) => {
    const blob = new Mesh(new IcosahedronGeometry(1, 1), leafMat);
    blob.scale.set(rx, ry, rz);
    blob.position.set(px, py, pz);
    blob.castShadow = true;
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
      g.add(cone);
    }
    const trunk = new Mesh(new CylinderGeometry(radius * 0.08, radius * 0.14, h * 0.22, 10), trunkMat);
    trunk.position.y = h * 0.11;
    trunk.castShadow = true;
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
    g.add(trunk);
    addCanopyBlob(radius * 1.04, h * 0.38, radius * 1.04, 0, trunkH + h * 0.22, 0);
    addCanopyBlob(radius * 0.68, h * 0.28, radius * 0.68, -radius * 0.4, trunkH + h * 0.16, radius * 0.16);
    addCanopyBlob(radius * 0.6, h * 0.24, radius * 0.6, radius * 0.32, trunkH + h * 0.14, -radius * 0.2);
    const lower = new Mesh(new IcosahedronGeometry(radius * 0.56, 1), leafMat);
    lower.scale.y = 0.65;
    lower.position.set(radius * 0.24, trunkH + h * 0.08, 0);
    lower.castShadow = true;
    g.add(lower);
  }

  return g;
}

function setSkyBackground(scene: Scene, disposables: (() => void)[]) {
  const tex = makeSkyGradientTexture();
  disposables.push(() => tex.dispose());
  scene.background = tex;
}

export function createYardPreview3D(palette: YardPreviewPalette): YardPreview3D {
  const scene = new Scene();

  const content = new Group();
  content.name = "yard-content";
  scene.add(content);

  const plantMeshes = new Map<string, Mesh | Group>();
  const disposables: (() => void)[] = [];
  setSkyBackground(scene, disposables);
  // Rebuilt on every drag move. Keep the live texture so the previous one is freed.
  let grassTex: CanvasTexture | null = null;

  const hemi = new HemisphereLight(0xc8dff5, 0x6a9a62, 0.72);
  scene.add(hemi);
  const ambient = new AmbientLight(0xfff8ee, 0.28);
  scene.add(ambient);
  const sun = new DirectionalLight(0xfff4e0, 1.25);
  sun.position.set(12, 40, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 200;
  const shadowRange = 80;
  sun.shadow.camera.left = -shadowRange;
  sun.shadow.camera.right = shadowRange;
  sun.shadow.camera.top = shadowRange;
  sun.shadow.camera.bottom = -shadowRange;
  sun.shadow.bias = -0.0002;
  scene.add(sun);

  function clearContent() {
    while (content.children.length) {
      const child = content.children[0];
      content.remove(child);
      disposeObject(child);
    }
    plantMeshes.clear();
  }

  function disposeObject(obj: Object3D) {
    obj.traverse((node: Object3D) => {
      if (node instanceof Mesh) {
        node.geometry?.dispose();
        const mat = node.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      }
    });
  }

  function rebuild(lot: Lot, selectedId: string | null, live: { id: string; x: number; y: number } | null, overlay: boolean) {
    clearContent();

    grassTex?.dispose();
    grassTex = makeNoiseTexture(palette.moss, palette.mossDeep, 160, 26);

    const lotW = lot.widthFt * FT;
    const lotD = lot.depthFt * FT;
    const marginN = GROUND_MARGIN_N_FT;
    const marginS = Math.min(southApronDepthFt(lot, live, 4 / 3), lot.depthFt * 0.08 + 12) * FT;
    const marginSide = GROUND_MARGIN_SIDE_FT;
    const groundW = lotW + marginSide * 2;
    const groundD = lotD + marginN + marginS;
    const groundCx = lotW / 2;
    const groundCz = (lotD + marginS - marginN) / 2;

    const mossBase = hexToColor(palette.moss);
    const groundThickness = 0.08;
    const ground = new Mesh(
      new BoxGeometry(groundW, groundThickness, groundD),
      new MeshStandardMaterial({
        map: grassTex,
        color: mossBase,
        emissive: mossBase.clone().multiplyScalar(0.28),
        emissiveIntensity: 0.18,
        roughness: 0.92,
        metalness: 0,
        transparent: overlay,
        opacity: overlay ? 0.42 : 1,
      }),
    );
    ground.name = "yard-ground";
    ground.position.set(groundCx, groundThickness / 2, groundCz);
    ground.receiveShadow = true;
    content.add(ground);

    const camHintZ = lotD - Math.max(0.75, lotD * 0.012);
    sun.position.set(lotW * 0.25, Math.max(lotD, lotW) * 0.85, camHintZ + lotD * 0.35);
    sun.target.position.set(lotW / 2, 0, lotD * 0.4);
    scene.add(sun.target);

    const fogFar = Math.max(lotW, lotD) * 3.2;
    scene.fog = new Fog(YARD_PREVIEW_SKY, fogFar * 0.72, fogFar);

    const spots = [...lot.spots].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
    for (const spot of spots) {
      addSpotMesh(content, spot, palette, overlay);
    }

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
      const wpos = lotToWorld(row.pos.x, row.pos.y);
      group.position.copy(wpos);
      group.userData.placedId = row.placed.id;
      group.traverse((node: Object3D) => {
        node.userData.placedId = row.placed.id;
      });
      content.add(group);
      plantMeshes.set(row.placed.id, group);
    }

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
    clearContent();
    grassTex?.dispose();
    grassTex = null;
    disposables.forEach((fn) => fn());
    scene.fog = null;
  }

  return { scene, plantMeshes, rebuild, setOverlay, pickPlant, worldFromScreen, dispose };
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(YARD_PREVIEW_SKY, 1);
}