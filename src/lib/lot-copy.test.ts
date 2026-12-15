import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { duplicateLotName } from "./lot-copy.ts";

describe("duplicateLotName", () => {
  it("appends (copy) to the trimmed name", () => {
    assert.equal(duplicateLotName("Back yard"), "Back yard (copy)");
  });

  it("falls back for blank names", () => {
    assert.equal(duplicateLotName("   "), "Back lot (copy)");
  });

  it("keeps the copy name within the 80-char schema limit", () => {
    const long = "x".repeat(90);
    const copy = duplicateLotName(long);
    assert.ok(copy.length <= 80);
    assert.ok(copy.endsWith(" (copy)"));
  });
});
