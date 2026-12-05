import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BILLBOARD_TEXTURE_PATH_OVERRIDES,
  billboardPlantIds,
  plantUsesBillboard,
  resolveBillboardTextureUrl,
} from "./yard-preview-billboard-spec.ts";
import {
  BillboardTextureCache,
  markBillboardTextureShared,
} from "./yard-preview-billboard-texture-cache.ts";
import { isSharedPreviewTexture } from "./yard-preview-texture-singleton.ts";
import { KeyedMaterialWaits } from "./yard-preview-billboard-texture-waits.ts";
import { plantArchetype } from "./plant-archetypes.ts";
import { PLANTS } from "./plants.generated.ts";

describe("yard-preview billboard spec", () => {
  it("uses billboard only for tree-like plants with committed art", () => {
    const japanese = PLANTS.find((p) => p.id === "japanese-maple");
    const vine = PLANTS.find((p) => p.id === "vine-maple");
    const ponderosa = PLANTS.find((p) => p.id === "ponderosa-pine");
    assert.ok(japanese && vine && ponderosa);
    assert.equal(plantUsesBillboard(japanese), true);
    assert.equal(plantUsesBillboard(vine), false);
    assert.equal(plantUsesBillboard(ponderosa), false);
    assert.deepEqual(billboardPlantIds(PLANTS), ["japanese-maple"]);
  });

  it("saucer-magnolia needs a synced manifest slug (plant id or round-magnolia archetype)", () => {
    const saucer = PLANTS.find((p) => p.id === "saucer-magnolia");
    assert.ok(saucer);
    assert.equal(plantArchetype(saucer), "round-magnolia");
    assert.equal(saucer.heightFt, 20);
    assert.equal(saucer.spreadFt, 20);
    // No PNG committed on main → manifest omits slug → procedural mesh in View.
    assert.equal(resolveBillboardTextureUrl(saucer), null);
    assert.equal(plantUsesBillboard(saucer), false);
  });

  it("maps japanese-maple to a public texture path via override", () => {
    const japanese = PLANTS.find((p) => p.id === "japanese-maple");
    assert.ok(japanese);
    assert.equal(
      resolveBillboardTextureUrl(japanese),
      "/textures/trees/japanese-maple/billboard.png",
    );
    assert.equal(
      BILLBOARD_TEXTURE_PATH_OVERRIDES["japanese-maple"],
      "/textures/trees/japanese-maple/billboard.png",
    );
  });

  it("resolves async texture waits per texture URL (shared across species)", () => {
    const waits = new KeyedMaterialWaits<{ map: string | null }>();
    const mapleA = { map: null as string | null };
    const mapleB = { map: null as string | null };
    const pine = { map: null as string | null };
    const url = "/textures/trees/japanese-maple/billboard.png";
    waits.add(url, mapleA);
    waits.add(url, mapleB);
    waits.add("/textures/trees/ponderosa-pine/billboard.png", pine);

    waits.resolve(url, (mat) => {
      mat.map = url;
    });

    assert.equal(mapleA.map, url);
    assert.equal(mapleB.map, url);
    assert.equal(pine.map, null);
    assert.equal(waits.pendingCount(url), 0);
    assert.equal(waits.pendingCount("/textures/trees/ponderosa-pine/billboard.png"), 1);

    waits.clear();
    assert.equal(waits.pendingCount("/textures/trees/ponderosa-pine/billboard.png"), 0);

    waits.add(url, mapleA);
    waits.discard(url, (mat) => {
      mat.map = null;
    });
    assert.equal(waits.pendingCount(url), 0);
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