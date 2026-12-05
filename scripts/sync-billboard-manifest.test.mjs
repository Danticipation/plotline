import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { collectBillboardSlugs, writeBillboardManifest } from "./sync-billboard-manifest.mjs";

describe("sync-billboard-manifest", () => {
  it("does not write the committed manifest when imported as a module", () => {
    const manifestPath = join(
      import.meta.dirname,
      "..",
      "src/lib/yard-preview-billboard-manifest.generated.ts",
    );
    const before = statSync(manifestPath).mtimeMs;
    assert.deepEqual(collectBillboardSlugs(mkdtempSync(join(tmpdir(), "plotline-no-write-"))), []);
    const after = statSync(manifestPath).mtimeMs;
    assert.equal(after, before);
  });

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

  it("writeBillboardManifest writes only when invoked", () => {
    const treesRoot = mkdtempSync(join(tmpdir(), "plotline-billboards-write-"));
    const outPath = join(treesRoot, "manifest.ts");
    mkdirSync(join(treesRoot, "saucer-magnolia"), { recursive: true });
    writeFileSync(join(treesRoot, "saucer-magnolia", "billboard.png"), "fake");

    writeBillboardManifest({ treesRoot, outPath });

    assert.match(readFileSync(outPath, "utf8"), /saucer-magnolia/);
  });
});