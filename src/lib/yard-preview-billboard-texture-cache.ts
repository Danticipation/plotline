import { markSharedPreviewTexture } from "@/lib/yard-preview-texture-singleton";

type TextureUserData = { userData: Record<string, unknown> };

/** Shared billboard PNG entries survive per-mesh dispose during plant rebuilds. */
export function markBillboardTextureShared(tex: TextureUserData): void {
  markSharedPreviewTexture(tex);
}

/**
 * Tracks in-flight / cached billboard textures by plant id.
 * `invalidate()` bumps epoch so late loader callbacks are ignored.
 */
export class BillboardTextureCache<T extends TextureUserData> {
  private epoch = 0;
  private readonly byPlantId = new Map<string, T>();

  get(plantId: string): T | undefined {
    return this.byPlantId.get(plantId);
  }

  delete(plantId: string): void {
    this.byPlantId.delete(plantId);
  }

  set(plantId: string, tex: T): void {
    markBillboardTextureShared(tex);
    this.byPlantId.set(plantId, tex);
  }

  values(): T[] {
    return [...this.byPlantId.values()];
  }

  beginLoadEpoch(): number {
    return this.epoch;
  }

  invalidate(): void {
    this.epoch += 1;
    this.byPlantId.clear();
  }

  shouldAcceptLoad(epoch: number, plantId: string, tex: T): boolean {
    return epoch === this.epoch && this.byPlantId.get(plantId) === tex;
  }
}