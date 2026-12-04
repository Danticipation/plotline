import type { Placed } from "./types";

/** A proposed change to plants already on the plan. */
export type BudgetTrialChange =
  | { op: "add"; plantId: string; x: number; y: number }
  | { op: "move"; id: string; x: number; y: number }
  | { op: "remove"; id: string }
  | { op: "replace"; id: string; plantId: string; x: number; y: number };

function nextTrialId(placed: readonly Placed[]): string {
  const used = new Set(placed.map((plant) => plant.id));
  let n = 0;
  let id = `trial-${n}`;
  while (used.has(id)) {
    n += 1;
    id = `trial-${n}`;
  }
  return id;
}

/**
 * Plants that would be on the lot after the suggestion.
 * Adds append. Moves keep the same plant. Removes drop that id.
 * Replacements swap the plant on that id so the old and new prices are not both counted.
 */
export function placedAfterBudgetTrial(
  placed: readonly Placed[],
  changes: readonly BudgetTrialChange[],
): Placed[] {
  let next = placed.map((plant) => ({ ...plant }));

  for (const change of changes) {
    switch (change.op) {
      case "add":
        next.push({
          id: nextTrialId(next),
          plantId: change.plantId,
          x: change.x,
          y: change.y,
        });
        break;
      case "move":
        next = next.map((plant) =>
          plant.id === change.id ? { ...plant, x: change.x, y: change.y } : plant,
        );
        break;
      case "remove":
        next = next.filter((plant) => plant.id !== change.id);
        break;
      case "replace": {
        const index = next.findIndex((plant) => plant.id === change.id);
        if (index < 0) {
          next.push({
            id: change.id,
            plantId: change.plantId,
            x: change.x,
            y: change.y,
          });
          break;
        }
        next[index] = {
          id: change.id,
          plantId: change.plantId,
          x: change.x,
          y: change.y,
        };
        break;
      }
      default: {
        const unexpected: never = change;
        throw new Error(`Unhandled budget trial change: ${JSON.stringify(unexpected)}`);
      }
    }
  }

  return next;
}
