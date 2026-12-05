import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BILLBOARD_PLANT_IDS,
  BILLBOARD_TEXTURE_PATHS,
  plantUsesBillboard,
} from "./yard-preview-billboard-spec.ts";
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
});