import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BILLBOARD_PLANT_IDS,
  BILLBOARD_TEXTURE_PATHS,
  plantUsesBillboard,
} from "./yard-preview-billboard-spec.ts";
import {
  BillboardTextureCache,
  markBillboardTextureShared,
} from "./yard-preview-billboard-texture-cache.ts";
import { isSharedPreviewTexture } from "./yard-preview-texture-singleton.ts";
import { KeyedMaterialWaits } from "./yard-preview-billboard-texture-waits.ts";
import { PLANTS } from "./plants.generated.ts";

describe("yard-preview billboard spec", () => {
  it("pilot: only japanese-maple uses a billboard", () => {
    assert.deepEqual([...BILLBOARD_PLANT_IDS], ["japanese-maple"]);
    const japanese = PLANTS.find((p) => p.id === "japanese-maple");
    const vine = PLANTS.find((p) => p.id === "vine-maple");
    assert.ok(japanese && vine);
    assert.equal(plantUsesBillboard(japanese), true);
    assert.equal(plantUsesBillboard(vine), false);
  });

  it("maps japanese-maple to a public texture path", () => {
    assert.equal(
      BILLBOARD_TEXTURE_PATHS["japanese-maple"],
      "/textures/trees/japanese-maple/billboard.png",
    );
  });

  it("resolves async texture waits per plant id only", () => {
    const waits = new KeyedMaterialWaits<{ map: string | null }>();
    const mapleA = { map: null as string | null };
    const mapleB = { map: null as string | null };
    const pine = { map: null as string | null };
    waits.add("japanese-maple", mapleA);
    waits.add("japanese-maple", mapleB);
    waits.add("ponderosa-pine", pine);

    waits.resolve("japanese-maple", (mat) => {
      mat.map = "/textures/trees/japanese-maple/billboard.png";
    });

    assert.equal(mapleA.map, "/textures/trees/japanese-maple/billboard.png");
    assert.equal(mapleB.map, "/textures/trees/japanese-maple/billboard.png");
    assert.equal(pine.map, null);
    assert.equal(waits.pendingCount("japanese-maple"), 0);
    assert.equal(waits.pendingCount("ponderosa-pine"), 1);

    waits.clear();
    assert.equal(waits.pendingCount("ponderosa-pine"), 0);

    waits.add("japanese-maple", mapleA);
    waits.discard("japanese-maple", (mat) => {
      mat.map = null;
    });
    assert.equal(waits.pendingCount("japanese-maple"), 0);
    assert.equal(mapleA.map, null);
  });

  it("marks in-flight billboard textures shared before load finishes", () => {
    const tex = { userData: {} as Record<string, unknown> };
    markBillboardTextureShared(tex);
    assert.equal(isSharedPreviewTexture(tex), true);
    const cache = new BillboardTextureCache<typeof tex>();
    cache.set("japanese-maple", tex);
    assert.equal(cache.get("japanese-maple"), tex);
  });

  it("rejects stale loader callbacks after dispose invalidates the cache", () => {
    const cache = new BillboardTextureCache<{ userData: Record<string, unknown> }>();
    const tex = { userData: {} };
    cache.set("japanese-maple", tex);
    const epoch = cache.beginLoadEpoch();
    assert.equal(cache.shouldAcceptLoad(epoch, "japanese-maple", tex), true);
    cache.invalidate();
    assert.equal(cache.shouldAcceptLoad(epoch, "japanese-maple", tex), false);
  });

  it("keeps in-flight cache entries before PNG decode (no image width yet)", () => {
    const cache = new BillboardTextureCache<{
      userData: Record<string, unknown>;
      image?: { width?: number };
    }>();
    const inflight: { userData: Record<string, unknown>; image?: { width?: number } } = {
      userData: {},
    };
    cache.set("japanese-maple", inflight);
    assert.equal(cache.get("japanese-maple"), inflight);
    assert.equal(inflight.image?.width, undefined);
    cache.set("japanese-maple", inflight);
    assert.equal(cache.get("japanese-maple"), inflight);
  });

  it("drops failed load entries so a later request can retry", () => {
    const cache = new BillboardTextureCache<{ userData: Record<string, unknown> }>();
    const tex = { userData: {} };
    cache.set("japanese-maple", tex);
    cache.delete("japanese-maple");
    assert.equal(cache.get("japanese-maple"), undefined);
  });
});