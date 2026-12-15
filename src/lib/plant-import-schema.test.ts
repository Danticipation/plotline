import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { plantImportRowSchema } from "./plant-import-schema.ts";

const baseRow = {
  id: "test-plant",
  name: "Test plant",
  latin: "Testus vulgaris",
  kind: "shrub",
  zoneMin: "6a",
  zoneMax: "9a",
  sun: "full",
  water: "moderate",
  heightFt: 10,
  spreadFt: 8,
  note: "A test row.",
};

describe("plant import schema", () => {
  it("accepts a minimal row without the new optional fields", () => {
    const parsed = plantImportRowSchema.safeParse(baseRow);
    assert.equal(parsed.success, true);
  });

  it("accepts a row with the new Phase Two fields", () => {
    const parsed = plantImportRowSchema.safeParse({
      ...baseRow,
      droughtTolerance: "high",
      leafHabit: "deciduous",
      spacingFt: 6,
      toxicity: { dogs: "toxic" },
      regional: [{ region: "pacific-northwest", nativeStatus: "native" }],
      sources: [
        {
          org: "Example University Extension",
          url: "https://example.edu/test-plant",
          facts: ["droughtTolerance"],
          status: "verified",
        },
      ],
    });
    assert.equal(parsed.success, true);
  });

  it("rejects an unknown field", () => {
    const parsed = plantImportRowSchema.safeParse({ ...baseRow, maker: "u" });
    assert.equal(parsed.success, false);
  });

  it("rejects a bad droughtTolerance value", () => {
    const parsed = plantImportRowSchema.safeParse({ ...baseRow, droughtTolerance: "extreme" });
    assert.equal(parsed.success, false);
  });

  it("treats a missing nativeStatus as unknown, not non-native", () => {
    const parsed = plantImportRowSchema.safeParse({
      ...baseRow,
      regional: [{ region: "pacific-northwest" }],
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.regional?.[0]?.nativeStatus, undefined);
    }
  });
});
