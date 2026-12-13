import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  BILLBOARD_TEXTURE_PATH_OVERRIDES,
  billboardPlantIds,
  plantUsesBillboard,
  resolveBillboardTextureUrl,
  resolveBillboardTextureUrlCandidates,
} from "./yard-preview-billboard-spec.ts";
import { BILLBOARD_TEXTURE_SLUGS } from "./yard-preview-billboard-manifest.generated.ts";
import {
  BillboardTextureCache,
  markBillboardTextureShared,
} from "./yard-preview-billboard-texture-cache.ts";
import { isSharedPreviewTexture } from "./yard-preview-texture-singleton.ts";
import { KeyedMaterialWaits } from "./yard-preview-billboard-texture-waits.ts";
import { plantArchetype } from "./plant-archetypes.ts";
import { PLANTS } from "./plants.generated.ts";

const treesRoot = join(dirname(fileURLToPath(import.meta.url)), "../../public/textures/trees");

describe("yard-preview billboard spec", () => {
  it("every BILLBOARD_TEXTURE_SLUGS entry has a committed billboard.png", () => {
    assert.ok(BILLBOARD_TEXTURE_SLUGS.size > 0);
    for (const slug of BILLBOARD_TEXTURE_SLUGS) {
      const png = join(treesRoot, slug, "billboard.png");
      assert.equal(existsSync(png), true, `orphan manifest slug missing PNG: ${slug}`);
    }
  });

  it("uses billboard only for tree-like plants with committed art", () => {
    const japanese = PLANTS.find((p) => p.id === "japanese-maple");
    const vine = PLANTS.find((p) => p.id === "vine-maple");
    const ponderosa = PLANTS.find((p) => p.id === "ponderosa-pine");
    assert.ok(japanese && vine && ponderosa);
    assert.equal(plantUsesBillboard(japanese), true);
    assert.equal(plantUsesBillboard(vine), true); // lace-maple archetype now has billboard art
    assert.equal(plantUsesBillboard(ponderosa), true); // upright-pine archetype now has billboard art
    const treeIds = PLANTS.filter((p) => p.kind === "tree" || p.kind === "evergreen" || (p.kind === "edible" && p.heightFt >= 8)).map((p) => p.id).sort();
    assert.deepEqual(billboardPlantIds(PLANTS).sort(), treeIds);
  });

  it("saucer-magnolia uses its committed plant-id billboard.png", () => {
    const saucer = PLANTS.find((p) => p.id === "saucer-magnolia");
    assert.ok(saucer);
    assert.equal(plantArchetype(saucer), "round-magnolia");
    assert.equal(saucer.heightFt, 20);
    assert.equal(saucer.spreadFt, 20);
    assert.equal(
      resolveBillboardTextureUrl(saucer),
      "/textures/trees/saucer-magnolia/billboard.png",
    );
    assert.equal(plantUsesBillboard(saucer), true);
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

  it("candidate list falls through plant id → archetype → _default", () => {
    const leyland = PLANTS.find((p) => p.id === "leyland-cypress");
    assert.ok(leyland);
    assert.equal(plantArchetype(leyland), "spreading-cedar");
    // leyland-cypress has no plant-id override; spreading-cedar archetype has art, plus _default fallback.
    const leylandCandidates = resolveBillboardTextureUrlCandidates(leyland);
    assert.ok(leylandCandidates.length > 0, 'leyland-cypress should resolve via archetype or _default');
    assert.ok(plantUsesBillboard(leyland), 'leyland-cypress should use billboard via archetype art');

    // Historic bug: orphan plant-id slug in the Set without a PNG. Resolution
    // still lists archetype next so the loader can fall through on 404.
    const orphanSlugs = new Set(["leyland-cypress", "spreading-cedar"]);
    assert.deepEqual(resolveBillboardTextureUrlCandidates(leyland, orphanSlugs, {}), [
      "/textures/trees/leyland-cypress/billboard.png",
      "/textures/trees/spreading-cedar/billboard.png",
    ]);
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

  it("forEach unbinds a disposed map without dropping waiters for fallthrough", () => {
    const waits = new KeyedMaterialWaits<{ map: string | null }>();
    const mat = { map: "dead" as string | null };
    waits.add("leyland-cypress", mat);
    waits.forEach("leyland-cypress", (item) => {
      if (item.map === "dead") item.map = null;
    });
    assert.equal(mat.map, null);
    assert.equal(waits.pendingCount("leyland-cypress"), 1);
    waits.resolve("leyland-cypress", (item) => {
      item.map = "spreading-cedar";
    });
    assert.equal(mat.map, "spreading-cedar");
    assert.equal(waits.pendingCount("leyland-cypress"), 0);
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
