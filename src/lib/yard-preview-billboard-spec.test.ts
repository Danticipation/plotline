import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BILLBOARD_PLANT_IDS,
  BILLBOARD_TEXTURE_PATHS,
  plantUsesBillboard,
} from "./yard-preview-billboard-spec.ts";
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
  });
});