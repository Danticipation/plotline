import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  type Camera,
  type Object3D,
} from "three";
import type { Plant } from "@/lib/plants";
import {
  BILLBOARD_TEXTURE_PATHS,
  plantUsesBillboard,
} from "@/lib/yard-preview-billboard-spec";
import { BillboardTextureCache, markBillboardTextureShared } from "@/lib/yard-preview-billboard-texture-cache";
import { KeyedMaterialWaits } from "@/lib/yard-preview-billboard-texture-waits";
import { hexToColor } from "@/lib/yard-preview-textures";

export { BILLBOARD_PLANT_IDS, BILLBOARD_TEXTURE_PATHS, plantUsesBillboard } from "@/lib/yard-preview-billboard-spec";

type Palette = { moss: string };

const loader = new TextureLoader();
const textureCache = new BillboardTextureCache<Texture>();
const materialsWaitingForTexture = new KeyedMaterialWaits<MeshStandardMaterial>();

function applyLoadedTexture(plantId: string, tex: Texture, epoch: number) {
  if (!textureCache.shouldAcceptLoad(epoch, plantId, tex)) return;
  tex.colorSpace = SRGBColorSpace;
  markBillboardTextureShared(tex);
  materialsWaitingForTexture.resolve(plantId, (mat) => {
    mat.map = tex;
    mat.needsUpdate = true;
  });
}

function textureForPlant(plantId: string): Texture | null {
  const hit = textureCache.get(plantId);
  if (hit) return hit;
  const url = BILLBOARD_TEXTURE_PATHS[plantId];
  if (!url) return null;
  const epoch = textureCache.beginLoadEpoch();
  const tex = loader.load(url, (loaded) => applyLoadedTexture(plantId, loaded, epoch));
  textureCache.set(plantId, tex);
  return tex;
}

export function disposeBillboardTextures() {
  const toDispose = textureCache.values();
  textureCache.invalidate();
  materialsWaitingForTexture.clear();
  for (const tex of toDispose) {
    tex.dispose();
  }
}

type OverlayOptions = {
  overlay: boolean;
  selected: boolean;
  palette: Palette;
};

/**
 * Camera-facing tree sprite: width = spreadFt, height = heightFt, base on y=0.
 * Meshes use userData.billboardY for per-frame Y rotation toward the camera.
 */
export function buildBillboardPlantMesh(plant: Plant, opts: OverlayOptions): Group {
  const { overlay, selected, palette } = opts;
  const g = new Group();
  const h = plant.heightFt;
  const w = plant.spreadFt;

  const tex = textureForPlant(plant.id);
  const mat = new MeshStandardMaterial({
    color: new Color(0xffffff),
    map: tex ?? undefined,
    roughness: 0.85,
    metalness: 0,
    transparent: true,
    opacity: overlay ? 0.72 : 1,
    alphaTest: 0.5,
    side: DoubleSide,
    depthWrite: true,
    emissive: selected ? hexToColor(palette.moss) : new Color(0x000000),
    emissiveIntensity: selected ? 0.12 : 0,
  });
  mat.userData.plantRole = "leaf";
  const img = tex?.image as { width?: number } | undefined;
  if (tex && (!img || !img.width)) {
    materialsWaitingForTexture.add(plant.id, mat);
  }

  const plane = new Mesh(new PlaneGeometry(w, h), mat);
  plane.position.y = h / 2;
  plane.castShadow = true;
  plane.receiveShadow = true;
  plane.userData.billboardY = true;
  g.add(plane);
  return g;
}

const worldPos = new Vector3();

/** Y-up billboarding: rotate sprite around Y to face the camera (no roll). */
export function updateBillboardMeshes(plantRoots: Iterable<Object3D>, camera: Camera) {
  for (const root of plantRoots) {
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if (!node.userData.billboardY) return;
      node.getWorldPosition(worldPos);
      const cam = camera.position;
      node.rotation.y = Math.atan2(cam.x - worldPos.x, cam.z - worldPos.z);
    });
  }
}