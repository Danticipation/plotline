import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  BILLBOARD_TEXTURE_PATH_OVERRIDES,
  GENERAL_BILLBOARD_DIR,
  GENERAL_BILLBOARD_FILES,
  billboardPlantIds,
  plantUsesBillboard,
  resolveBillboardTextureUrl,
  resolveBillboardTextureUrlCandidates,
  resolveGeneralBillboardFile,
  resolveGeneralBillboardUrl,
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
  it("every BILLBOARD_TEXTURE_SLUGS entry has a committed billboard.webp", () => {
    assert.ok(BILLBOARD_TEXTURE_SLUGS.size > 0);
    for (const slug of BILLBOARD_TEXTURE_SLUGS) {
      const png = join(treesRoot, slug, "billboard.webp");
      assert.equal(existsSync(png), true, `orphan manifest slug missing PNG: ${slug}`);
    }
  });

  it("uses billboard for all plants (general PNG or fallback covers every plant)", () => {
    const japanese = PLANTS.find((p) => p.id === "japanese-maple");
    const hydrangea = PLANTS.find((p) => p.id === "hydrangea");
    assert.ok(japanese && hydrangea);
    assert.equal(plantUsesBillboard(japanese), true);
    assert.equal(plantUsesBillboard(hydrangea), true);
    assert.equal(billboardPlantIds(PLANTS).length, PLANTS.length);
  });

  it("saucer-magnolia uses its committed plant-id billboard.webp", () => {
    const saucer = PLANTS.find((p) => p.id === "saucer-magnolia");
    assert.ok(saucer);
    assert.equal(plantArchetype(saucer), "round-magnolia");
    assert.equal(saucer.heightFt, 20);
    assert.equal(saucer.spreadFt, 20);
    assert.equal(
      resolveBillboardTextureUrl(saucer),
      "/textures/trees/saucer-magnolia/billboard.webp",
    );
    assert.equal(plantUsesBillboard(saucer), true);
  });

  it("maps japanese-maple to a public texture path via override", () => {
    const japanese = PLANTS.find((p) => p.id === "japanese-maple");
    assert.ok(japanese);
    assert.equal(
      resolveBillboardTextureUrl(japanese),
      "/textures/trees/japanese-maple/billboard.webp",
    );
    assert.equal(
      BILLBOARD_TEXTURE_PATH_OVERRIDES["japanese-maple"],
      "/textures/trees/japanese-maple/billboard.webp",
    );
  });

  it("candidate list falls through plant id -> general -> archetype -> _default", () => {
    const leyland = PLANTS.find((p) => p.id === "leyland-cypress");
    assert.ok(leyland);
    assert.equal(plantArchetype(leyland), "spreading-cedar");
    const leylandCandidates = resolveBillboardTextureUrlCandidates(leyland);
    assert.ok(leylandCandidates.length > 0, "leyland-cypress should resolve");
    assert.ok(plantUsesBillboard(leyland), "leyland-cypress should use billboard");

    // Orphan plant-id slug with no PNG: plant-id, then general category PNG,
    // then archetype, then _default so the loader can fall through on 404.
    const orphanSlugs = new Set(["leyland-cypress", "spreading-cedar", "_default"]);
    assert.deepEqual(resolveBillboardTextureUrlCandidates(leyland, orphanSlugs, {}), [
      "/textures/trees/leyland-cypress/billboard.webp",
      `${GENERAL_BILLBOARD_DIR}/conifer-pine.webp`,
      "/textures/trees/spreading-cedar/billboard.webp",
      "/textures/trees/_default/billboard.webp",
    ]);
  });

  it("maps plants to the closest general billboard", () => {
    assert.equal(GENERAL_BILLBOARD_DIR, "/textures/trees/general");
    const cases: Array<[string, string]> = [
      ["red-oak", "deciduous-tree"],
      ["japanese-maple", "small-ornamental-tree"],
      ["ponderosa-pine", "conifer-pine"],
      ["hydrangea", "rounded-shrub"],
      ["boxwood", "upright-hedge"],
      ["lavender", "flowering-perennial"],
      ["feather-reed", "ornamental-grass"],
      ["creeping-thyme", "groundcover-mound"],
      ["grape", "vine"],
      ["agave", "desert-succulent"],
      ["golden-barrel", "golden-barrel-cactus"],
      ["saguaro", "cactus"],
    ];
    for (const [id, expected] of cases) {
      const p = PLANTS.find((x) => x.id === id);
      assert.ok(p, id);
      assert.equal(resolveGeneralBillboardFile(p), expected, id);
      assert.equal(resolveGeneralBillboardUrl(p), `${GENERAL_BILLBOARD_DIR}/${expected}.webp`, id);
    }
  });

  it("every plant maps to a known general billboard file", () => {
    for (const plant of PLANTS) {
      const file = resolveGeneralBillboardFile(plant);
      assert.ok(file, `${plant.id} should map to a general billboard`);
      assert.ok((GENERAL_BILLBOARD_FILES as readonly string[]).includes(file));
      const url = resolveGeneralBillboardUrl(plant);
      assert.match(url!, /^\/textures\/trees\/general\/.+\.webp$/);
    }
  });

  it("resolves async texture waits per texture URL (shared across species)", () => {
    const waits = new KeyedMaterialWaits<{ map: string | null }>();
    const mapleA = { map: null as string | null };
    const mapleB = { map: null as string | null };
    const pine = { map: null as string | null };
    const url = "/textures/trees/japanese-maple/billboard.webp";
    waits.add(url, mapleA);
    waits.add(url, mapleB);
    waits.add("/textures/trees/ponderosa-pine/billboard.webp", pine);

    waits.resolve(url, (mat) => {
      mat.map = url;
    });

    assert.equal(mapleA.map, url);
    assert.equal(mapleB.map, url);
    assert.equal(pine.map, null);
    assert.equal(waits.pendingCount(url), 0);
    assert.equal(waits.pendingCount("/textures/trees/ponderosa-pine/billboard.webp"), 1);

    waits.clear();
    assert.equal(waits.pendingCount("/textures/trees/ponderosa-pine/billboard.webp"), 0);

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
