import {
  CircleGeometry,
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
} from "@/lib/three";
import type { Plant } from "@/lib/plants";
import { resolveBillboardTextureUrl } from "@/lib/yard-preview-billboard-spec";
import { BillboardTextureCache, markBillboardTextureShared } from "@/lib/yard-preview-billboard-texture-cache";
import { KeyedMaterialWaits } from "@/lib/yard-preview-billboard-texture-waits";
import { singletonState } from "@/lib/yard-preview-texture-singleton";
import { hexToColor } from "@/lib/yard-preview-textures";

export {
  BILLBOARD_TEXTURE_PATH_OVERRIDES,
  BILLBOARD_TEXTURE_PATHS,
  billboardPlantIds,
  plantUsesBillboard,
  resolveBillboardTextureUrl,
} from "@/lib/yard-preview-billboard-spec";

type Palette = { moss: string };

type BillboardRuntime = {
  loader: TextureLoader;
  textureCache: BillboardTextureCache<Texture>;
  materialsWaitingForTexture: KeyedMaterialWaits<MeshStandardMaterial>;
};

const BILLBOARD_RUNTIME_KEY = "__plotlineYardBillboardRuntime";

function billboardRuntime(): BillboardRuntime {
  return singletonState(BILLBOARD_RUNTIME_KEY, () => ({
    loader: new TextureLoader(),
    textureCache: new BillboardTextureCache<Texture>(),
    materialsWaitingForTexture: new KeyedMaterialWaits<MeshStandardMaterial>(),
  }));
}

function applyLoadedTexture(cacheKey: string, tex: Texture, epoch: number) {
  const { textureCache, materialsWaitingForTexture } = billboardRuntime();
  if (!textureCache.shouldAcceptLoad(epoch, cacheKey, tex)) return;
  tex.colorSpace = SRGBColorSpace;
  markBillboardTextureShared(tex);
  materialsWaitingForTexture.resolve(cacheKey, (mat) => {
    mat.map = tex;
    mat.needsUpdate = true;
  });
}

function failBillboardLoad(cacheKey: string, tex: Texture, epoch: number) {
  const { textureCache, materialsWaitingForTexture } = billboardRuntime();
  if (!textureCache.shouldAcceptLoad(epoch, cacheKey, tex)) return;
  textureCache.delete(cacheKey);
  materialsWaitingForTexture.discard(cacheKey, (mat) => {
    if (mat.map === tex) mat.map = null;
    mat.needsUpdate = true;
  });
  tex.dispose();
}

function textureForUrl(cacheKey: string, url: string): Texture | null {
  const { loader, textureCache } = billboardRuntime();
  const hit = textureCache.get(cacheKey);
  // TextureLoader returns before decode; multiple same-species billboards share one in-flight entry.
  if (hit) return hit;
  const epoch = textureCache.beginLoadEpoch();
  const tex = loader.load(
    url,
    (loaded) => applyLoadedTexture(cacheKey, loaded, epoch),
    undefined,
    () => failBillboardLoad(cacheKey, tex, epoch),
  );
  textureCache.set(cacheKey, tex);
  return tex;
}

function textureForPlant(plant: Plant): Texture | null {
  const url = resolveBillboardTextureUrl(plant);
  if (!url) return null;
  return textureForUrl(url, url);
}

export function disposeBillboardTextures() {
  const { textureCache, materialsWaitingForTexture } = billboardRuntime();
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

  const url = resolveBillboardTextureUrl(plant);
  const tex = textureForPlant(plant);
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
  // No fill glow for photo sprites; write explicit zeros so applyPlantSelection restore reads defined values.
  mat.userData.leafFillEmissive = new Color(0x000000);
  mat.userData.leafFillIntensity = 0;
  const img = tex?.image as { width?: number } | undefined;
  const cacheKey = url ?? plant.id;
  if (tex && (!img || !img.width)) {
    billboardRuntime().materialsWaitingForTexture.add(cacheKey, mat);
  }

  const plane = new Mesh(new PlaneGeometry(w, h), mat);
  plane.position.y = h / 2;
  plane.castShadow = true;
  plane.receiveShadow = true;
  plane.userData.billboardY = true;
  g.add(plane);

  const cross = new Mesh(new PlaneGeometry(w * 0.92, h * 0.96), mat);
  cross.position.y = h / 2;
  // Cross card tracks billboard yaw + 90 so it stays perpendicular.
  cross.userData.billboardY = true;
  cross.userData.billboardYOffset = Math.PI / 2;
  cross.castShadow = true;
  cross.receiveShadow = true;
  g.add(cross);

  const shadow = new Mesh(
    new CircleGeometry(w * 0.38, 16),
    new MeshStandardMaterial({
      color: 0x1c2418,
      roughness: 1,
      transparent: true,
      opacity: overlay ? 0.1 : 0.2,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  shadow.renderOrder = -1;
  shadow.userData.plantRole = "shadow";
  g.add(shadow);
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
      const offset = (node.userData.billboardYOffset as number | undefined) ?? 0;
      node.rotation.y = Math.atan2(cam.x - worldPos.x, cam.z - worldPos.z) + offset;
    });
  }
}