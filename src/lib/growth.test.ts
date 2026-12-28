import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GROWTH_YEARS, growthFraction, isGrowthEstimate, plantGrowthScale } from "./growth.ts";

describe("growthFraction", () => {
  it("starts every plant at the same small nursery share at Year 0", () => {
    assert.equal(growthFraction("fast", 0), growthFraction("slow", 0));
    assert.ok(growthFraction("moderate", 0) > 0);
    assert.ok(growthFraction("moderate", 0) < 0.2);
  });

  it("increases monotonically by year and never exceeds mature size", () => {
    for (const rate of ["slow", "moderate", "fast"] as const) {
      let previous = 0;
      for (let year = 0; year <= 40; year++) {
        const fraction = growthFraction(rate, year);
        assert.ok(fraction >= previous, `${rate} year ${year}`);
        assert.ok(fraction <= 1, `${rate} year ${year}`);
        previous = fraction;
      }
    }
  });

  it("orders fast above moderate above slow at every sample year after planting", () => {
    for (const year of GROWTH_YEARS.filter((y) => y > 0)) {
      assert.ok(growthFraction("fast", year) > growthFraction("moderate", year));
      assert.ok(growthFraction("moderate", year) > growthFraction("slow", year));
    }
  });

  it("treats a missing growth rate and a missing year defensively", () => {
    assert.equal(growthFraction(undefined, 5), growthFraction("moderate", 5));
    assert.equal(growthFraction("fast", -3), growthFraction("fast", 0));
    assert.equal(growthFraction("fast", Number.NaN), growthFraction("fast", 0));
  });
});

describe("plantGrowthScale", () => {
  it("keeps mature view at full catalog size", () => {
    assert.equal(plantGrowthScale({ growthRate: "slow" }, "mature"), 1);
    assert.equal(plantGrowthScale({}, "mature"), 1);
  });

  it("scales estimate views by the plant's growth rate", () => {
    assert.equal(plantGrowthScale({ growthRate: "fast" }, 5), growthFraction("fast", 5));
    assert.equal(plantGrowthScale({}, 5), growthFraction("moderate", 5));
  });

  it("marks only year views as estimates", () => {
    assert.equal(isGrowthEstimate("mature"), false);
    for (const year of GROWTH_YEARS) assert.equal(isGrowthEstimate(year), true);
  });
});
