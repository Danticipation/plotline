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