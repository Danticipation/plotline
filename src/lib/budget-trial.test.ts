import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { placedAfterBudgetTrial, type BudgetTrialChange } from "./budget-trial.ts";
import type { Placed } from "./types.ts";

const existing: Placed[] = [
  { id: "p0", plantId: "oak", x: 2, y: 3 },
  { id: "p1", plantId: "shrub", x: 8, y: 4 },
];

const prices: Record<string, number> = { oak: 400, shrub: 80, maple: 200 };

function total(plants: readonly Placed[]): number {
  return plants.reduce((sum, plant) => sum + (prices[plant.plantId] ?? 0), 0);
}

describe("placedAfterBudgetTrial", () => {
  it("keeps plants already on the plan when suggesting an add", () => {
    const cap = 500;
    const adds: BudgetTrialChange[] = [{ op: "add", plantId: "maple", x: 12, y: 6 }];
    const addsOnly = placedAfterBudgetTrial([], adds);
    const withExisting = placedAfterBudgetTrial(existing, adds);

    assert.deepEqual(
      addsOnly.map((plant) => plant.plantId),
      ["maple"],
    );
    assert.deepEqual(
      withExisting.map((plant) => plant.plantId),
      ["oak", "shrub", "maple"],
    );
    assert.equal(total(addsOnly) > cap, false);
    assert.equal(total(withExisting) > cap, true);
  });

  it("drops a removed id and leaves the other plants", () => {
    const next = placedAfterBudgetTrial(existing, [{ op: "remove", id: "p0" }]);
    assert.deepEqual(
      next.map((plant) => plant.id),
      ["p1"],
    );
    assert.equal(total(next), 80);
  });

  it("replaces one plant in place instead of counting old and new", () => {
    const next = placedAfterBudgetTrial(existing, [
      { op: "replace", id: "p0", plantId: "maple", x: 5, y: 5 },
    ]);
    assert.equal(next.length, 2);
    assert.equal(next[0]?.plantId, "maple");
    assert.equal(next[0]?.id, "p0");
    assert.equal(next[1]?.plantId, "shrub");
    assert.equal(total(next), 280);
    assert.equal(total(existing), 480);
  });

  it("moves a plant without adding a second copy", () => {
    const next = placedAfterBudgetTrial(existing, [{ op: "move", id: "p0", x: 11, y: 1 }]);
    assert.equal(next.length, 2);
    assert.equal(next[0]?.plantId, "oak");
    assert.equal(next[0]?.x, 11);
    assert.equal(next[0]?.y, 1);
    assert.equal(total(next), total(existing));
  });

  it("counts a repeated replacement once", () => {
    const once = placedAfterBudgetTrial(existing, [
      { op: "replace", id: "p0", plantId: "maple", x: 5, y: 5 },
    ]);
    const twice = placedAfterBudgetTrial(once, [
      { op: "replace", id: "p0", plantId: "maple", x: 5, y: 5 },
    ]);
    assert.equal(twice.length, 2);
    assert.equal(total(twice), total(once));
  });

  it("does not mutate the plan it was given", () => {
    const snapshot = existing.map((plant) => ({ ...plant }));
    placedAfterBudgetTrial(existing, [
      { op: "replace", id: "p0", plantId: "maple", x: 1, y: 1 },
      { op: "remove", id: "p1" },
    ]);
    assert.deepEqual(existing, snapshot);
  });
});
