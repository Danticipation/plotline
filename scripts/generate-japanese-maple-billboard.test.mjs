import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { describe, it } from "node:test";
import {
  buildJapaneseMaplePlaceholderPng,
  writeJapaneseMaplePlaceholder,
} from "./generate-japanese-maple-billboard.mjs";

describe("generate-japanese-maple-billboard", () => {
  it("buildJapaneseMaplePlaceholderPng returns a valid PNG signature", () => {
    const png = buildJapaneseMaplePlaceholderPng();
    assert.equal(png.readUInt32BE(0), 0x89504e47);
    assert.equal(png[1], 0x50);
  });

  it("writeJapaneseMaplePlaceholder skips when file exists and force is false", () => {
    const dir = mkdtempSync(join(tmpdir(), "plotline-jp-maple-"));
    const outPath = join(dir, "japanese-maple", "billboard.png");
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, "custom-art-bytes", "utf8");

    assert.equal(writeJapaneseMaplePlaceholder({ outPath, force: false }), "skipped");
    assert.equal(readFileSync(outPath, "utf8"), "custom-art-bytes");
  });

  it("writeJapaneseMaplePlaceholder overwrites when force is true", () => {
    const dir = mkdtempSync(join(tmpdir(), "plotline-jp-maple-"));
    const outPath = join(dir, "japanese-maple", "billboard.png");
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, "custom-art-bytes", "utf8");

    assert.equal(writeJapaneseMaplePlaceholder({ outPath, force: true }), "written");
    const bytes = readFileSync(outPath);
    assert.equal(bytes.readUInt32BE(0), 0x89504e47);
    assert.notEqual(bytes.toString("utf8"), "custom-art-bytes");
  });

  it("writeJapaneseMaplePlaceholder writes when file is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "plotline-jp-maple-"));
    const outPath = join(dir, "japanese-maple", "billboard.png");

    assert.equal(writeJapaneseMaplePlaceholder({ outPath }), "written");
    assert.equal(readFileSync(outPath).readUInt32BE(0), 0x89504e47);
  });
});