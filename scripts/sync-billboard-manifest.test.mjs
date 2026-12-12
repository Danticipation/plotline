import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  collectBillboardSlugs,
  formatBillboardManifestSource,
  writeBillboardManifest,
} from "./sync-billboard-manifest.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const committedTrees = join(repoRoot, "public/textures/trees");
const committedManifest = join(
  repoRoot,
  "src/lib/yard-preview-billboard-manifest.generated.ts",
);

describe("sync-billboard-manifest", () => {
  it("does not write the committed manifest when imported as a module", () => {
    const before = statSync(committedManifest).mtimeMs;
    assert.deepEqual(collectBillboardSlugs(mkdtempSync(join(tmpdir(), "plotline-no-write-"))), []);
    const after = statSync(committedManifest).mtimeMs;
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

  it("skips orphan folders that lack billboard.png (wrong name or empty)", () => {
    const root = mkdtempSync(join(tmpdir(), "plotline-billboards-orphan-"));
    mkdirSync(join(root, "ponderosa-pine"), { recursive: true });
    writeFileSync(join(root, "ponderosa-pine", "ponderosa-pine.png"), "fake");
    mkdirSync(join(root, "leyland-cypress"), { recursive: true });
    mkdirSync(join(root, "lace-maple"), { recursive: true });
    writeFileSync(join(root, "lace-maple", "billboard.png"), "fake");

    assert.deepEqual(collectBillboardSlugs(root), ["lace-maple"]);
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

  it("committed BILLBOARD_TEXTURE_SLUGS matches disk billboard.png files only", () => {
    const onDisk = collectBillboardSlugs(committedTrees);
    const expected = formatBillboardManifestSource(onDisk);
    const actual = readFileSync(committedManifest, "utf8");
    assert.equal(
      actual,
      expected,
      "manifest is stale — run node scripts/sync-billboard-manifest.mjs",
    );
    for (const slug of onDisk) {
      assert.equal(
        existsSync(join(committedTrees, slug, "billboard.png")),
        true,
        `missing public/textures/trees/${slug}/billboard.png`,
      );
    }
    // Guard the historic failure mode: plant-id folders without billboard.png
    // must never appear in the committed Set.
    assert.equal(onDisk.includes("leyland-cypress"), false);
    assert.equal(onDisk.includes("ponderosa-pine"), false);
  });
});