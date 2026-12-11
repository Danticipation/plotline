#!/usr/bin/env node
/**
 * One-off helper to regenerate the placeholder billboard PNG (256×512, power-of-two).
 * Committed output: public/textures/trees/japanese-maple/billboard.png
 *
 * Does not overwrite an existing file unless --force is passed (protects custom art).
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { isMainModule } from "./with-app-env.mjs";

const W = 256;
const H = 512;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_OUT_PATH = join(root, "public/textures/trees/japanese-maple/billboard.png");

function insideTree(px, py) {
  const nx = (px - W / 2) / (W * 0.42);
  const ny = 1 - py / (H * 0.92);
  if (ny < 0.05) return false;
  if (ny < 0.22) {
    const trunk = Math.abs(nx) < 0.12;
    return trunk;
  }
  const canopyY = (ny - 0.22) / 0.78;
  const spread = 0.35 + Math.sin(canopyY * Math.PI) * 0.55;
  const lobes =
    spread +
    0.08 * Math.sin(nx * 9 + canopyY * 4) +
    0.06 * Math.cos(nx * 6 - canopyY * 5);
  const edge = Math.abs(nx) - lobes;
  return edge < 0.02;
}

/** @returns {Buffer} PNG bytes for the green placeholder silhouette. */
export function buildJapaneseMaplePlaceholderPng() {
  const raw = Buffer.alloc((W * H + H) * 4);
  let offset = 0;
  for (let y = 0; y < H; y++) {
    raw[offset++] = 0;
    for (let x = 0; x < W; x++) {
      const on = insideTree(x + 0.5, y + 0.5);
      const edge = on ? 1 : 0;
      const r = edge ? 0x2a : 0;
      const g = edge ? 0x4f : 0;
      const b = edge ? 0x28 : 0;
      const a = edge ? 0xff : 0x00;
      raw[offset++] = r;
      raw[offset++] = g;
      raw[offset++] = b;
      raw[offset++] = a;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type);
    const body = Buffer.concat([typeBuf, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * @param {{ outPath?: string; force?: boolean }} [options]
 * @returns {"written" | "skipped"}
 */
export function writeJapaneseMaplePlaceholder(options = {}) {
  const outPath = options.outPath ?? DEFAULT_OUT_PATH;
  const force = options.force ?? false;
  if (!force && existsSync(outPath)) {
    return "skipped";
  }
  const png = buildJapaneseMaplePlaceholderPng();
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, png);
  return "written";
}

if (isMainModule(import.meta.url)) {
  const force = process.argv.includes("--force");
  const result = writeJapaneseMaplePlaceholder({ force });
  const outPath = DEFAULT_OUT_PATH;
  if (result === "skipped") {
    console.log(
      `skip ${outPath} (already exists; pass --force to replace with the green placeholder)`,
    );
    process.exitCode = 0;
  } else {
    console.log("wrote", outPath);
  }
}