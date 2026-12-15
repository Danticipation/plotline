import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { usePlot } from "./store.ts";

const state = () => usePlot.getState();

function configured() {
  usePlot.getState().reset();
  const s = usePlot.getState();
  s.configure({ name: "T", widthFt: 60, depthFt: 80, soil: "loam", placeId: "corvallis", unit: "ft", typical: false });
  return s;
}

describe("store undo/redo", () => {
  it("undo restores the pre-operation lot, redo reapplies it", () => {
    configured();
    const id1 = state().addPlant("tree", 10, 10);
    assert.equal(usePlot.getState().lot.placed.length, 1);
    usePlot.getState().undo();
    assert.equal(usePlot.getState().lot.placed.length, 0);
    usePlot.getState().redo();
    assert.equal(usePlot.getState().lot.placed.length, 1);
    assert.equal(usePlot.getState().lot.placed[0]?.id, id1);
  });

  it("clears the redo branch after a new edit", () => {
    configured();
    state().addPlant("tree", 10, 10);
    usePlot.getState().undo();
    assert.equal(usePlot.getState().lot.placed.length, 0);
    const id2 = state().addPlant("tree", 20, 20);
    assert.equal(usePlot.getState().lot.placed.length, 1);
    assert.equal(usePlot.getState().lot.placed[0]?.id, id2);
    usePlot.getState().redo();
    assert.equal(usePlot.getState().lot.placed.length, 1);
    assert.equal(usePlot.getState().lot.placed[0]?.id, id2);
  });

  it("undo and redo work for spots too", () => {
    configured();
    const spotId = state().addSpot({ kind: "bed", x: 5, y: 5, w: 10, h: 10 });
    assert.equal(usePlot.getState().lot.spots.length, 1);
    usePlot.getState().undo();
    assert.equal(usePlot.getState().lot.spots.length, 0);
    usePlot.getState().redo();
    assert.equal(usePlot.getState().lot.spots.length, 1);
    assert.equal(usePlot.getState().lot.spots[0]?.id, spotId);
  });
});
