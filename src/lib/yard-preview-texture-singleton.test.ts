import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canvasTextureLive,
  isSharedPreviewTexture,
  markSharedPreviewTexture,
  resetSharedPreviewTextures,
  singletonState,
} from "./yard-preview-texture-singleton.ts";

describe("yard-preview texture singleton", () => {
  it("reuses global singleton state across module reload simulations", () => {
    const key = "__plotlineTestSingleton";
    const a = singletonState(key, () => ({ n: 1 }));
  const b = singletonState(key, () => ({ n: 2 }));
    assert.equal(a, b);
    assert.equal(a.n, 1);
    delete (globalThis as Record<string, unknown>)[key];
  });

  it("tracks shared preview textures outside texture.userData", () => {
    const tex = { image: { width: 4, height: 4 } };
    assert.equal(isSharedPreviewTexture(tex), false);
    markSharedPreviewTexture(tex);
    assert.equal(isSharedPreviewTexture(tex), true);
    resetSharedPreviewTextures();
    assert.equal(isSharedPreviewTexture(tex), false);
  });

  it("treats empty canvas textures as not live", () => {
    assert.equal(
      canvasTextureLive({ userData: {}, image: { width: 0, height: 0 } } as never),
      false,
    );
    assert.equal(canvasTextureLive({ userData: {}, image: { width: 8, height: 8 } } as never), true);
  });
});