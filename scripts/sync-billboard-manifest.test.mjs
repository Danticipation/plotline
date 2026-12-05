import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { collectBillboardSlugs } from "./sync-billboard-manifest.mjs";

describe("sync-billboard-manifest", () => {
  it("collects folder slugs that contain billboard.png", () => {
    const root = mkdtempSync(join(tmpdir(), "plotline-billboards-"));
    mkdirSync(join(root, "saucer-magnolia"), { recursive: true });
    writeFileSync(join(root, "saucer-magnolia", "billboard.png"), "fake");
    mkdirSync(join(root, "japanese-maple"), { recursive: true });
    writeFileSync(join(root, "japanese-maple", "billboard.png"), "fake");
    mkdirSync(join(root, "empty-folder"), { recursive: true });

    assert.deepEqual(collectBillboardSlugs(root), ["japanese-maple", "saucer-magnolia"]);
  });

  it("includes round-magnolia archetype folder when present", () => {
    const root = mkdtempSync(join(tmpdir(), "plotline-billboards-"));
    mkdirSync(join(root, "round-magnolia"), { recursive: true });
    writeFileSync(join(root, "round-magnolia", "billboard.png"), "fake");

    assert.deepEqual(collectBillboardSlugs(root), ["round-magnolia"]);
  });
});