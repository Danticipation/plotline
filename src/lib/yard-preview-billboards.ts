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
import { resolveBillboardTextureUrlCandidates } from "@/lib/yard-preview-billboard-spec";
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
  resolveBillboardTextureUrlCandidates,
} from "@/lib/yard-preview-billboard-spec";

type Palette = { moss: string };

type UrlLoadSubscriber = {
  waitKey: string;
  /** Advance this plant's candidate chain after the shared URL fails. */
  onFail: () => void;
};

type InFlightUrlLoad = {
  tex: Texture;
  epoch: number;
  subscribers: UrlLoadSubscriber[];
};

type BillboardRuntime = {
  loader: TextureLoader;
  /** Decoded (or in-flight) textures keyed by public URL. */
  textureCache: BillboardTextureCache<Texture>;
  /** In-flight URL loads so plant-id → archetype fallthrough shares one request. */
  inFlightByUrl: Map<string, InFlightUrlLoad>;
  /** Materials waiting keyed by plant id (survives plant-id → archetype fallthrough). */
  materialsWaitingForTexture: KeyedMaterialWaits<MeshStandardMaterial>;
};

const BILLBOARD_RUNTIME_KEY = "__plotlineYardBillboardRuntime";

function billboardRuntime(): BillboardRuntime {
  return singletonState(BILLBOARD_RUNTIME_KEY, () => ({
    loader: new TextureLoader(),
    textureCache: new BillboardTextureCache<Texture>(),
    inFlightByUrl: new Map(),
    materialsWaitingForTexture: new KeyedMaterialWaits<MeshStandardMaterial>(),
  }));
}

function bindTextureToWaiters(waitKey: string, tex: Texture) {
  const { materialsWaitingForTexture } = billboardRuntime();
  materialsWaitingForTexture.resolve(waitKey, (mat) => {
    mat.map = tex;
    mat.needsUpdate = true;
  });
}

function isDecoded(tex: Texture): boolean {
  const img = tex.image as { width?: number } | undefined;
  return Boolean(img?.width);
}

/**
 * Load one public URL, sharing in-flight requests. `onFail` runs for every
 * subscriber when the shared request errors (so each plant can try its next candidate).
 */
function loadBillboardUrl(url: string, subscriber: UrlLoadSubscriber): Texture {
  const { loader, textureCache, inFlightByUrl } = billboardRuntime();

  const cached = textureCache.get(url);
  if (cached && isDecoded(cached)) {
    bindTextureToWaiters(subscriber.waitKey, cached);
    return cached;
  }

  const existing = inFlightByUrl.get(url);
  if (existing) {
    existing.subscribers.push(subscriber);
    return existing.tex;
  }

  const epoch = textureCache.beginLoadEpoch();
  const subscribers: UrlLoadSubscriber[] = [subscriber];
  const tex = loader.load(
    url,
    (loaded) => {
      const flight = inFlightByUrl.get(url);
      inFlightByUrl.delete(url);
      if (!textureCache.shouldAcceptLoad(epoch, url, tex)) return;
      loaded.colorSpace = SRGBColorSpace;
      markBillboardTextureShared(loaded);
      for (const sub of flight?.subscribers ?? subscribers) {
        bindTextureToWaiters(sub.waitKey, loaded);
      }
    },
    undefined,
    () => {
      const flight = inFlightByUrl.get(url);
      inFlightByUrl.delete(url);
      if (!textureCache.shouldAcceptLoad(epoch, url, tex)) return;
      textureCache.delete(url);
      // Unbind before dispose so live materials never sample a disposed map
      // (black sprites) while the candidate chain tries the next URL. Keep
      // waiters queued so a later archetype / _default bind can still paint them.
      const { materialsWaitingForTexture } = billboardRuntime();
      const failedSubs = flight?.subscribers ?? subscribers;
      for (const sub of failedSubs) {
        materialsWaitingForTexture.forEach(sub.waitKey, (mat) => {
          if (mat.map === tex) {
            mat.map = null;
            mat.needsUpdate = true;
          }
        });
      }
      tex.dispose();
      for (const sub of failedSubs) {
        sub.onFail();
      }
    },
  );
  textureCache.set(url, tex);
  inFlightByUrl.set(url, { tex, epoch, subscribers });
  return tex;
}

/**
 * Try candidate URLs in order. Materials wait on `waitKey` (plant id) so a
 * plant-id 404 can still paint them when an archetype / _default PNG loads.
 */
function textureForUrlChain(
  waitKey: string,
  urls: readonly string[],
  onExhausted: () => void,
): Texture | null {
  if (urls.length === 0) {
    onExhausted();
    return null;
  }

  const tryAt = (index: number): Texture | null => {
    if (index >= urls.length) {
      onExhausted();
      return null;
    }
    const url = urls[index]!;
    return loadBillboardUrl(url, {
      waitKey,
      onFail: () => {
        tryAt(index + 1);
      },
    });
  };

  return tryAt(0);
}

function textureForPlant(plant: Plant, onExhausted: () => void): Texture | null {
  const urls = resolveBillboardTextureUrlCandidates(plant);
  if (urls.length === 0) {
    onExhausted();
    return null;
  }
  return textureForUrlChain(plant.id, urls, onExhausted);
}

export function disposeBillboardTextures() {
  const { textureCache, materialsWaitingForTexture, inFlightByUrl } = billboardRuntime();
  const toDispose = textureCache.values();
  textureCache.invalidate();
  materialsWaitingForTexture.clear();
  inFlightByUrl.clear();
  for (const tex of toDispose) {
    tex.dispose();
  }
}

type OverlayOptions = {
  overlay: boolean;
  selected: boolean;
  palette: Palette;
};

export type BillboardMeshOptions = OverlayOptions & {
  /** Built when every candidate texture URL fails — replaces empty billboard planes. */
  buildFallback?: () => Group;
};

function replaceGroupContents(target: Group, source: Group) {
  while (target.children.length > 0) {
    target.remove(target.children[0]!);
  }
  while (source.children.length > 0) {
    target.add(source.children[0]!);
  }
  target.rotation.copy(source.rotation);
  for (const key of Object.keys(source.userData)) {
    target.userData[key] = source.userData[key];
  }
}

/**
 * Camera-facing tree sprite: width = spreadFt, height = heightFt, base on y=0.
 * Meshes use userData.billboardY for per-frame Y rotation toward the camera.
 */
export function buildBillboardPlantMesh(plant: Plant, opts: BillboardMeshOptions): Group {
  const { overlay, selected, palette, buildFallback } = opts;
  const g = new Group();
  const h = plant.heightFt;
  const w = plant.spreadFt;
  let settled = false;

  const settleExhausted = () => {
    if (settled) return;
    settled = true;
    billboardRuntime().materialsWaitingForTexture.discard(plant.id, (mat) => {
      mat.map = null;
      mat.needsUpdate = true;
    });
    if (buildFallback) {
      replaceGroupContents(g, buildFallback());
      return;
    }
    // No procedural fallback wired — hide empty sprite planes rather than leave ghosts.
    for (const child of g.children) {
      if (child.userData.billboardY) child.visible = false;
    }
  };

  const tex = textureForPlant(plant, settleExhausted);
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
  if (tex && !isDecoded(tex)) {
    billboardRuntime().materialsWaitingForTexture.add(plant.id, mat);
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

  // Third tilted crown card closes the X-seam when seen from above.
  const crown = new Mesh(new PlaneGeometry(w * 0.82, h * 0.82), mat);
  crown.position.y = h * 0.56;
  crown.rotation.x = -0.42;
  crown.userData.billboardY = true;
  crown.userData.billboardYOffset = -Math.PI / 3;
  crown.castShadow = true;
  crown.receiveShadow = true;
  g.add(crown);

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
