import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { plantArchetype } from "./plant-archetypes.ts";
import { PLANTS } from "./plants.generated.ts";

function plant(id: string) {
  const row = PLANTS.find((entry) => entry.id === id);
  assert.ok(row, `missing catalog plant ${id}`);
  return row;
}

function archetype(id: string) {
  return plantArchetype(plant(id));
}

describe("plantArchetype", () => {
  it("gives Japanese maple a lacy canopy, not a magnolia blob", () => {
    assert.equal(archetype("japanese-maple"), "lace-maple");
    assert.equal(archetype("southern-magnolia"), "round-magnolia");
    assert.equal(archetype("saucer-magnolia"), "round-magnolia");
    assert.notEqual(archetype("japanese-maple"), archetype("southern-magnolia"));
  });

  it("gives ponderosa pine an upright pine, not a cypress column", () => {
    assert.equal(archetype("ponderosa-pine"), "upright-pine");
    assert.equal(archetype("italian-cypress"), "columnar-cypress");
    assert.equal(archetype("leyland-cypress"), "spreading-cedar");
    assert.notEqual(archetype("ponderosa-pine"), archetype("italian-cypress"));
    assert.notEqual(archetype("ponderosa-pine"), archetype("leyland-cypress"));
  });

  it("covers shrubs, groundcovers, and grasses as their own silhouettes", () => {
    assert.equal(archetype("boxwood"), "clipped-hedge");
    assert.equal(archetype("hydrangea"), "shrub-mound");
    assert.equal(archetype("creeping-thyme"), "groundcover");
    assert.equal(archetype("feather-reed"), "ornamental-grass");
    assert.equal(archetype("agave"), "desert-spike");
    assert.equal(archetype("apple"), "fruit-tree");
  });

  it("assigns every catalog plant an archetype", () => {
    for (const plant of PLANTS) {
      const kind = plantArchetype(plant);
      assert.equal(typeof kind, "string", plant.id);
    }
  });
});
