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

  it("duplicates a plant as a new record, and undo removes it", () => {
    configured();
    const id = state().addPlant("tree", 10, 10);
    state().duplicatePlant(id);
    const s = usePlot.getState();
    assert.equal(s.lot.placed.length, 2);
    assert.notEqual(s.lot.placed[1]?.id, id);
    assert.equal(s.lot.placed[1]?.plantId, "tree");
    usePlot.getState().undo();
    assert.equal(usePlot.getState().lot.placed.length, 1);
  });

  it("duplicates a spot and keeps the copy inside the lot", () => {
    configured();
    const id = state().addSpot({ kind: "bed", x: 55, y: 75, w: 10, h: 10 });
    state().duplicateSpot(id);
    const s = usePlot.getState();
    assert.equal(s.lot.spots.length, 2);
    const copy = s.lot.spots[1];
    assert.ok(copy);
    assert.ok(copy.x + copy.w <= s.lot.widthFt);
    assert.ok(copy.y + copy.h <= s.lot.depthFt);
    assert.notEqual(copy.id, id);
  });

  it("brings a spot to the top of the draw order with undo", () => {
    configured();
    const driveway = state().addSpot({ kind: "driveway", x: 5, y: 5, w: 10, h: 10 });
    state().addSpot({ kind: "lawn", x: 5, y: 5, w: 10, h: 10 });
    assert.equal(usePlot.getState().lot.spots[0]?.id, driveway);
    state().bringSpotToFront(driveway);
    assert.equal(usePlot.getState().lot.spots[1]?.id, driveway);
    usePlot.getState().undo();
    assert.equal(usePlot.getState().lot.spots[0]?.id, driveway);
  });
});
