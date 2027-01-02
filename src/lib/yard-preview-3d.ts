import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Material,
  type PerspectiveCamera,
  type WebGLRenderer,
} from "@/lib/three";
import { plantGrowthScale, type GrowthView } from "@/lib/growth";
import { eastVector, northVector } from "@/lib/orientation";
import { getPlant } from "@/lib/plants";
import { isBuildingKind, isNoPlantSpotKind, type Lot, Spot, SpotKind } from "@/lib/types";
import { updateBillboardMeshes } from "@/lib/yard-preview-billboards";
import { buildPlantMesh, disposePlantMapCache } from "@/lib/yard-preview-plants";
import { isSharedPreviewTexture } from "@/lib/yard-preview-texture-singleton";
import {
  hexToColor,
  makeConcreteBumpTexture,
  makeConcreteTexture,
  makeGravelBumpTexture,
  makeGravelTexture,
  makeGrassAlbedoTexture,
  makeGrassBumpTexture,
  makePaverBumpTexture,
  makePaverTexture,
  makeSkyGradientTexture,
  makeSoilTexture,
  tileTexture,
} from "@/lib/yard-preview-textures";
import {
  createHouseStructure,
  createShopStructure,
  createShedStructure,
  createStructureMaterials,
  houseRoofRiseFt,
  houseWallHeightFt,
  shedWallHeightFt,
  SHED_ROOF_RISE_FT,
  shopWallHeightFt,
  SHOP_ROOF_RISE_FT,
  type StructureMaterials,
} from "@/lib/yard-preview-structures";

const FT = 1;

/** Horizontal hardscape / lawn slabs — box is Y-up safe without mesh.rotation.x. */
const SLAB_THICKNESS_FT = 0.05;
const GROUND_THICKNESS_FT = 0.08;
/** Dirt underlay sits fully below the lawn so the two boxes never share a face. */
const DIRT_THICKNESS_FT = 0.32;
const DIRT_TOP_Y = -0.05;

/** Match scene.background / fog; used as WebGL clear when the canvas is opaque. */
export const YARD_PREVIEW_SKY = 0xd4e8f4;

const GROUND_MARGIN_N_FT = 3;
const GROUND_MARGIN_S_FT = 18;
const GROUND_MARGIN_SIDE_FT = 8;

/**
 * Clip planes for the 3D view. Near stays 0.5 so stacked ground slabs do not z-fight.
 * Far covers max orbit distance plus the far side of the lot (and apron).
 */
export function yardViewClip(lot: Pick<Lot, "widthFt" | "depthFt">) {
  const span = Math.max(lot.widthFt, lot.depthFt);
  const maxDistance = Math.max(80, span * 4.5);
  const far = maxDistance + span + 64;
  return {
    near: 0.5,
    far,
    minDistance: Math.max(6, span * 0.2),
    maxDistance,
    fogNear: far * 0.42,
    fogFar: far * 0.92,
  };
}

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
  rebuild: (
    lot: Lot,
    selectedId: string | null,
    live: { id: string; x: number; y: number } | null,
    overlay: boolean,
    growthView?: GrowthView,
  ) => void;
  updateBillboards: (camera: PerspectiveCamera) => void;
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
      depthWrite: !overlay,
    });

  switch (kind) {
    case "lawn": {
      const map = makeGrassAlbedoTexture(palette.moss, palette.mossDeep);
      const bump = makeGrassBumpTexture();
      return new MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.14,
        color: new Color(0x5a944c),
        roughness: 0.9,
        metalness: 0,
        envMapIntensity: 0.28,
        transparent: overlay,
        opacity: overlay ? 0.55 : 1,
        depthWrite: !overlay,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
    }
    case "bed": {
      const map = makeSoilTexture(palette.clay, palette.paperDeep);
      return new MeshStandardMaterial({
        map,
        color: hexToColor(palette.clay).lerp(new Color(0x6a4a32), 0.15),
        roughness: 0.96,
        metalness: 0,
        envMapIntensity: 0.18,
        transparent: overlay,
        opacity: overlay ? 0.5 : 1,
        depthWrite: !overlay,
      });
    }
    case "patio": {
      const map = makePaverTexture("#e4d8c6", "#b8aea0");
      const bump = makePaverBumpTexture();
      tileTexture(map, 5, 5);
      tileTexture(bump, 5, 5);
      return new MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.06,
        color: new Color(0xe8dcc8),
        roughness: 0.58,
        metalness: 0.02,
        envMapIntensity: 0.45,
        transparent: overlay,
        opacity: overlay ? 0.48 : 1,
        depthWrite: !overlay,
      });
    }
    case "path": {
      const map = makePaverTexture("#d8d4cc", "#b4b0a8");
      const bump = makePaverBumpTexture();
      tileTexture(map, 7, 7);
      tileTexture(bump, 7, 7);
      return new MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.05,
        color: new Color(0xd6d2ca),
        roughness: 0.72,
        metalness: 0.02,
        envMapIntensity: 0.32,
        transparent: overlay,
        opacity: overlay ? 0.5 : 1,
        depthWrite: !overlay,
      });
    }
    case "water":
      return new MeshStandardMaterial({
        color: new Color(0x4a8cb0),
        roughness: 0.06,
        metalness: 0.22,
        envMapIntensity: 1.25,
        transparent: true,
        opacity: overlay ? 0.45 : 0.78,
        depthWrite: !overlay,
      });
    case "driveway": {
      const map = makeConcreteTexture();
      const bump = makeConcreteBumpTexture();
      tileTexture(map, 5, 5);
      tileTexture(bump, 5, 5);
      return new MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.045,
        color: new Color(0xd4d6d8),
        roughness: 0.82,
        metalness: 0.04,
        envMapIntensity: 0.38,
        transparent: overlay,
        opacity: overlay ? 0.52 : 1,
        depthWrite: !overlay,
      });
    }
    case "gravel": {
      const map = makeGravelTexture();
      const bump = makeGravelBumpTexture();
      tileTexture(map, 6, 6);
      tileTexture(bump, 6, 6);
      return new MeshStandardMaterial({
        map,
        bumpMap: bump,
        bumpScale: 0.09,
        color: new Color(0xcfc2ab),
        roughness: 0.96,
        metalness: 0,
        envMapIntensity: 0.22,
        transparent: overlay,
        opacity: overlay ? 0.55 : 1,
        depthWrite: !overlay,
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

/** Extra height above the yard ground top so slabs never share a face with the lawn. */
function slabLiftAboveGround(kind: SpotKind): number {
  switch (kind) {
    case "lawn":
      return 0.02;
    case "bed":
      return 0.088;
    case "water":
      return 0.034;
    case "driveway":
    case "path":
    case "gravel":
    case "patio":
      return 0.048;
    case "house":
    case "shop":
    case "shed":
      return 0.04;
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

function hardscapeSlabThickness(kind: SpotKind): number {
  if (kind === "driveway" || kind === "path" || kind === "patio" || kind === "gravel") return 0.09;
  return SLAB_THICKNESS_FT;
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
  const lift = slabLiftAboveGround(spot.kind);
  const thickness = hardscapeSlabThickness(spot.kind);
  const mesh = new Mesh(
    new BoxGeometry(w, thickness, d),
    spotMaterial(spot.kind, palette, overlay),
  );
  mesh.position.set(pos.x, GROUND_THICKNESS_FT + lift + thickness / 2, pos.z);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = spot.kind === "driveway" || spot.kind === "path" || spot.kind === "gravel" ? 3 : 2;
  mesh.name = `slab-${spot.id}`;
  mesh.userData.spotKind = spot.kind;
  mesh.userData.spotId = spot.id;
  parent.add(mesh);

  if (spot.kind === "bed") {
    const borderH = thickness + 0.015;
    const borderMat = new MeshStandardMaterial({
      color: new Color(0x5b4733),
      roughness: 0.9,
      metalness: 0,
      transparent: overlay,
      opacity: overlay ? 0.5 : 1,
    });
    const y = GROUND_THICKNESS_FT + lift + thickness / 2 - borderH / 2 + 0.01;
    const bw = 0.16;
    const strips: [number, number, number, number][] = [
      [w + bw, bw, 0, -d / 2],
      [w + bw, bw, 0, d / 2],
      [bw, d + bw, -w / 2, 0],
      [bw, d + bw, w / 2, 0],
    ];
    for (const [sw, sd, sx, sz] of strips) {
      const strip = new Mesh(new BoxGeometry(sw, borderH, sd), borderMat);
      strip.position.set(pos.x + sx, y, pos.z + sz);
      strip.castShadow = false;
      strip.receiveShadow = true;
      strip.renderOrder = 2.5;
      parent.add(strip);
    }
  }

  if (spot.kind === "driveway" || spot.kind === "path" || spot.kind === "patio" || spot.kind === "gravel") {
    const edgeH = thickness * 0.42;
    const slabBottom = GROUND_THICKNESS_FT + lift;
    const edge = new Mesh(
      new BoxGeometry(w + 0.3, edgeH, d + 0.3),
      new MeshStandardMaterial({
        color: new Color(spot.kind === "patio" || spot.kind === "gravel" ? 0xb8aea0 : 0xb0b2b4),
        roughness: 0.88,
        metalness: 0.03,
        envMapIntensity: 0.25,
        transparent: overlay,
        opacity: overlay ? 0.5 : 1,
        depthWrite: !overlay,
      }),
    );
    edge.position.set(pos.x, slabBottom - 0.006 - edgeH / 2, pos.z);
    edge.receiveShadow = true;
    edge.castShadow = false;
    edge.renderOrder = 1;
    parent.add(edge);
  }
}

function addSpotMesh(
  parent: Object3D,
  spot: Spot,
  palette: YardPreviewPalette,
  overlay: boolean,
  materials: StructureMaterials,
) {
  const cx = spot.x + spot.w / 2;
  const cz = spot.y + spot.h / 2;
  const pos = lotToWorld(cx, cz);

  if (spot.kind === "house" || spot.kind === "shop" || spot.kind === "shed") {
    const structure =
      spot.kind === "house"
        ? createHouseStructure(spot, materials)
        : spot.kind === "shop"
          ? createShopStructure(spot, materials)
          : createShedStructure(spot, materials);
    structure.position.copy(pos);
    structure.position.y = GROUND_THICKNESS_FT;
    parent.add(structure);
    // Soft contact skirt around the foundation mimics ambient occlusion at zero shader cost.
    const skirt = new Mesh(
      new PlaneGeometry(spot.w * FT + 1.1, spot.h * FT + 1.1),
      new MeshStandardMaterial({
        color: new Color(0x2a2c24),
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: overlay ? 0.08 : 0.2,
        depthWrite: false,
      }),
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.set(pos.x, GROUND_THICKNESS_FT + 0.045, pos.z);
    skirt.renderOrder = 1;
    parent.add(skirt);
    return;
  }

  addFlatSpotMesh(parent, spot, palette, overlay, pos);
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

function plantsKey(lot: Lot, overlay: boolean, growthView: GrowthView): string {
  return `${overlay ? 1 : 0}|${growthView}|${lot.placed.map((p) => `${p.id}:${p.plantId}`).join(",")}`;
}

function pointInSpot(x: number, z: number, spot: Spot): boolean {
  return x >= spot.x && x <= spot.x + spot.w && z >= spot.y && z <= spot.y + spot.h;
}

/** Stand plants on the yard ground or the hardscape slab underfoot so scaled year views stay visible. */
function plantStandY(lot: Lot, x: number, z: number): number {
  let y = GROUND_THICKNESS_FT;
  for (const spot of lot.spots) {
    if (isBuildingKind(spot.kind) || !pointInSpot(x, z, spot)) continue;
    y = Math.max(
      y,
      GROUND_THICKNESS_FT + slabLiftAboveGround(spot.kind) + hardscapeSlabThickness(spot.kind),
    );
  }
  return y;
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
    color: new Color(0x4f8a42),
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.22,
  });
  const mesh = new InstancedMesh(geo, mat, samples.length);
  mesh.name = "lawn-blades";
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    dummy.position.set(s.x * FT, GROUND_THICKNESS_FT + 0.04, s.z * FT);
    dummy.rotation.set((rng() - 0.5) * 0.25, s.rot, (rng() - 0.5) * 0.2);
    dummy.scale.set(s.s, s.h, s.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
}

function disposeMaterialMaps(mat: MeshStandardMaterial) {
  const map = mat.map;
  const bump = mat.bumpMap;
  const norm = mat.normalMap;
  if (map && !isSharedPreviewTexture(map)) map.dispose();
  if (bump && !isSharedPreviewTexture(bump)) bump.dispose();
  if (norm && !isSharedPreviewTexture(norm)) norm.dispose();
}

function releaseMaterial(mat: Material, disposedMats: Set<Material>) {
  if (disposedMats.has(mat)) return;
  disposedMats.add(mat);
  if (mat instanceof MeshStandardMaterial) {
    disposeMaterialMaps(mat);
    if (isSharedPreviewTexture(mat.map)) mat.map = null;
    if (isSharedPreviewTexture(mat.bumpMap)) mat.bumpMap = null;
    if (mat.normalMap && isSharedPreviewTexture(mat.normalMap)) mat.normalMap = null;
  }
  mat.dispose();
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
  plantsRoot.renderOrder = 2;

  const plantMeshes = new Map<string, Mesh | Group>();
  const disposables: (() => void)[] = [];
  setSkyBackground(scene, disposables);
  let lastHardscapeKey = "";
  let lastPlantsKey = "";

  const hemi = new HemisphereLight(0xd7e8f6, 0x6a7e58, 0.58);
  scene.add(hemi);
  const ambient = new AmbientLight(0xfff4e8, 0.18);
  scene.add(ambient);
  const fill = new DirectionalLight(0xc5d6e8, 0.38);
  fill.position.set(-18, 16, -8);
  scene.add(fill);
  const sun = new DirectionalLight(0xfff3dc, 1.85);
  sun.castShadow = true;
  const shadowSize = isHandheldDevice() ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.065;
  sun.shadow.radius = 1.5;
  sun.shadow.camera.near = 1;
  scene.add(sun);
  scene.add(sun.target);

  function clearGroup(group: Group) {
    const disposedMats = new Set<Material>();
    while (group.children.length) {
      const child = group.children[0];
      group.remove(child);
      disposeObject(child, disposedMats);
    }
  }

  function disposeObject(obj: Object3D, disposedMats: Set<Material> = new Set<Material>()) {
    obj.traverse((node: Object3D) => {
      if (node instanceof InstancedMesh) {
        node.geometry?.dispose();
        const mat = node.material;
        if (Array.isArray(mat)) mat.forEach((m) => releaseMaterial(m, disposedMats));
        else if (mat) releaseMaterial(mat, disposedMats);
        return;
      }
      if (node instanceof Mesh) {
        node.geometry?.dispose();
        const mat = node.material;
        if (Array.isArray(mat)) mat.forEach((m) => releaseMaterial(m, disposedMats));
        else if (mat) releaseMaterial(mat, disposedMats);
      }
    });
  }

  function aimSun(lot: Lot) {
    const lotW = lot.widthFt * FT;
    const lotD = lot.depthFt * FT;
    const span = Math.max(lotW, lotD);
    sun.target.position.set(lotW / 2, 0, lotD * 0.42);
    const east = eastVector(lot);
    const north = northVector(lot);
    const eastOff = lotW * 0.22 - lotW / 2;
    const southOff = lotD + Math.max(18, lotD * 0.28) - lotD * 0.42;
    sun.position.set(
      sun.target.position.x + east.x * eastOff - north.x * southOff,
      Math.max(28, span * 0.95),
      sun.target.position.z + east.y * eastOff - north.y * southOff,
    );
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

    if (!overlay) {
      const dirt = new Mesh(
        new BoxGeometry(groundW + 1.2, DIRT_THICKNESS_FT, groundD + 1.2),
        new MeshStandardMaterial({
          map: makeSoilTexture(palette.clay, palette.paperDeep),
          color: hexToColor(palette.clay).lerp(new Color(0x4a3728), 0.35),
          roughness: 0.97,
          metalness: 0,
          envMapIntensity: 0.12,
        }),
      );
      dirt.position.set(groundCx, DIRT_TOP_Y - DIRT_THICKNESS_FT / 2, groundCz);
      dirt.receiveShadow = false;
      dirt.castShadow = false;
      hardscape.add(dirt);
    }

    const grassMap = makeGrassAlbedoTexture(palette.moss, palette.mossDeep);
    const grassBump = makeGrassBumpTexture();
    tileTexture(grassMap, Math.max(6, lot.widthFt / 8), Math.max(6, lot.depthFt / 8));
    tileTexture(grassBump, Math.max(6, lot.widthFt / 8), Math.max(6, lot.depthFt / 8));
    const ground = new Mesh(
      new BoxGeometry(groundW, GROUND_THICKNESS_FT, groundD),
      new MeshStandardMaterial({
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.16,
        color: new Color(0x5a944c),
        roughness: 0.9,
        metalness: 0,
        envMapIntensity: 0.28,
        transparent: overlay,
        opacity: overlay ? 0.42 : 1,
        depthWrite: !overlay,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    );
    ground.name = "yard-ground";
    ground.position.set(groundCx, GROUND_THICKNESS_FT / 2, groundCz);
    ground.receiveShadow = true;
    hardscape.add(ground);

    aimSun(lot);
    const clip = yardViewClip(lot);
    scene.fog = overlay ? null : new Fog(YARD_PREVIEW_SKY, clip.fogNear, clip.fogFar);

    const spots = [...lot.spots].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
    const structureMaterials = createStructureMaterials(overlay, palette);
    for (const spot of spots) {
      addSpotMesh(hardscape, spot, palette, overlay, structureMaterials);
    }
    addInstancedLawnGrass(hardscape, lot, palette, overlay);
  }

  function rebuildPlants(
    lot: Lot,
    selectedId: string | null,
    live: { id: string; x: number; y: number } | null,
    overlay: boolean,
    growthView: GrowthView,
  ) {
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
      const group = buildPlantMesh(row.plant, palette, overlay, row.placed.id === selectedId);
      // Slight size variance per placed ID so duplicate trees do not look cloned.
      let h = 2166136261;
      for (let i = 0; i < row.placed.id.length; i++) h = Math.imul(h ^ row.placed.id.charCodeAt(i), 16777619);
      const variance = 0.94 + ((h >>> 0) % 1000) / 1000 * 0.12;
      group.scale.setScalar(variance);
      group.position.copy(lotToWorld(row.pos.x, row.pos.y));
      group.position.y = plantStandY(lot, row.pos.x, row.pos.y);
      const growthScale = plantGrowthScale(row.plant, growthView);
      if (growthScale !== 1) group.scale.setScalar(growthScale);
      group.userData.placedId = row.placed.id;
      group.traverse((node: Object3D) => {
        node.userData.placedId = row.placed.id;
      });
      plantsRoot.add(group);
      plantMeshes.set(row.placed.id, group);
    }
  }

  function applyPlantSelection(selectedId: string | null) {
    const moss = hexToColor(palette.moss);
    for (const [id, group] of plantMeshes) {
      const on = id === selectedId;
      group.traverse((node: Object3D) => {
        if (!(node instanceof Mesh)) return;
        const mat = node.material;
        if (!(mat instanceof MeshStandardMaterial)) return;
        const role = mat.userData.plantRole as string | undefined;
        if (role === "leaf") {
          if (on) {
            mat.emissive.copy(moss);
            mat.emissiveIntensity = 0.08;
          } else {
            // Restore fill glow; fallback to black if material predates userData
            const fill = mat.userData.leafFillEmissive as import("three").Color | undefined;
            mat.emissive.copy(fill ?? new Color(0x000000));
            mat.emissiveIntensity = (mat.userData.leafFillIntensity as number | undefined) ?? 0;
          }
          return;
        }
        if (role === "accent") {
          const hex = mat.userData.accentHex as number | undefined;
          mat.emissive.copy(on && hex != null ? new Color(hex).multiplyScalar(0.2) : new Color(0x000000));
          mat.emissiveIntensity = on ? 0.06 : 0;
        }
      });
    }
  }

  function rebuild(
    lot: Lot,
    selectedId: string | null,
    live: { id: string; x: number; y: number } | null,
    overlay: boolean,
    growthView: GrowthView = "mature",
  ) {
    const nextHardscape = hardscapeKey(lot, overlay);
    if (nextHardscape !== lastHardscapeKey) {
      rebuildHardscape(lot, live, overlay);
      lastHardscapeKey = nextHardscape;
    }

    const nextPlants = plantsKey(lot, overlay, growthView);
    if (nextPlants !== lastPlantsKey) {
      rebuildPlants(lot, selectedId, live, overlay, growthView);
      lastPlantsKey = nextPlants;
    }

    applyPlantSelection(selectedId);

    for (const placed of lot.placed) {
      const mesh = plantMeshes.get(placed.id);
      if (!mesh) continue;
      const pos = live?.id === placed.id ? live : placed;
      mesh.position.copy(lotToWorld(pos.x, pos.y));
      mesh.position.y = plantStandY(lot, pos.x, pos.y);
    }
  }

  function bindRenderer(renderer: WebGLRenderer) {
    const pmrem = new PMREMGenerator(renderer);
    const envScene = new Scene();
    envScene.background = new Color(0xc8def0);
    envScene.add(new HemisphereLight(0xe8f2ff, 0x5a7048, 1.35));
    const rt = pmrem.fromScene(envScene, 0.03, 0.1, 100);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.52;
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

  function updateBillboards(camera: PerspectiveCamera) {
    updateBillboardMeshes(plantMeshes.values(), camera);
  }

  function dispose() {
    clearGroup(hardscape);
    clearGroup(plantsRoot);
    plantMeshes.clear();
    lastHardscapeKey = "";
    lastPlantsKey = "";
    disposePlantMapCache();
    disposables.forEach((fn) => fn());
    scene.fog = null;
  }

  return {
    scene,
    plantMeshes,
    rebuild,
    updateBillboards,
    bindRenderer,
    setOverlay,
    pickPlant,
    worldFromScreen,
    dispose,
  };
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
    return shopWallHeightFt(spot) + SHOP_ROOF_RISE_FT + 0.75;
  }
  if (kind === "shed") {
    return shedWallHeightFt(spot) + SHED_ROOF_RISE_FT + 0.5;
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
      spot.kind === "gravel" ||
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
      case "gravel":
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

export function isHandheldDevice() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse), (max-width: 820px)").matches;
}

export function configureRenderer(renderer: WebGLRenderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const cap = isHandheldDevice() ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor(YARD_PREVIEW_SKY, 1);
}