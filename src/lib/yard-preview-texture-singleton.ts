/** HMR-safe singletons so preview teardown does not dispose textures still used after a hot reload. */

export type TextureUserData = { userData: Record<string, unknown> };

export function singletonState<T>(key: string, create: () => T): T {
  const root = globalThis as typeof globalThis & Record<string, T | undefined>;
  const existing = root[key];
  if (existing !== undefined) return existing;
  const created = create();
  root[key] = created;
  return created;
}

export function canvasTextureLive(tex: TextureUserData): boolean {
  const image = (tex as { image?: { width?: number; height?: number } }).image;
  return Boolean(image && image.width && image.height);
}

const SHARED_PREVIEW_TEXTURES_KEY = "__plotlineYardSharedPreviewTextures";

/** Textures reused across plant rebuilds (never store this flag on `texture.userData`). */
export function sharedPreviewTextures(): WeakSet<object> {
  return singletonState(SHARED_PREVIEW_TEXTURES_KEY, () => new WeakSet<object>());
}

export function markSharedPreviewTexture(tex: object): void {
  sharedPreviewTextures().add(tex);
}

export function isSharedPreviewTexture(tex: unknown): boolean {
  return typeof tex === "object" && tex !== null && sharedPreviewTextures().has(tex);
}

export function resetSharedPreviewTextures(): void {
  const root = globalThis as typeof globalThis & Record<string, unknown>;
  root[SHARED_PREVIEW_TEXTURES_KEY] = new WeakSet<object>();
}