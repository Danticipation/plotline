#!/usr/bin/env node
/**
 * Generates billboard PNGs (256├ù512, PNG+alpha) for every tree archetype
 * that does not yet have one. Uses raw PNG encoding (no external deps).
 *
 * Usage: node scripts/generate-archetype-billboards.mjs
 */
import { createWriteStream, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const W = 256;
const H = 512;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------------------
// Raw PNG writer (no deps) ΓÇö same technique as generate-japanese-maple-billboard.mjs
// ---------------------------------------------------------------------------
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tb = Buffer.from(type);
  const body = Buffer.concat([tb, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function writePng(pixels, outPath) {
  // pixels: Uint8ClampedArray or Buffer of W*H*4 RGBA rows, top-to-bottom
  const raw = Buffer.alloc((W * H + H) * 4);
  let off = 0;
  for (let y = 0; y < H; y++) {
    raw[off++] = 0; // filter byte
    for (let x = 0; x < W; x++) {
      const src = (y * W + x) * 4;
      raw[off++] = pixels[src];
      raw[off++] = pixels[src + 1];
      raw[off++] = pixels[src + 2];
      raw[off++] = pixels[src + 3];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const png = Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", compressed), chunk("IEND", Buffer.alloc(0))]);
  mkdirSync(dirname(outPath), { recursive: true });
  createWriteStream(outPath).end(png);
  console.log("wrote", outPath);
}

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
// Pseudo-random based on position (deterministic)
function hash(x, y) {
  let h = ((x * 1619 + y * 31337) ^ 0xdeadbeef) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b) >>> 0; h ^= h >>> 16;
  return (h & 0xffff) / 0xffff;
}

// ---------------------------------------------------------------------------
// Pixel builders ΓÇö each returns a {r,g,b,a} for one pixel
// ---------------------------------------------------------------------------

/**
 * Core shading helper: given a boolean "inside canopy" and a local
 * normalised (nx, canopyY), return a shaded green colour.
 * edge0 = outer edge, edge1 = inner darkening threshold (0..1 dist from edge)
 */
function shadedGreen({ r0, g0, b0, r1, g1, b1 }, edgeDist, x, y, aa = 0.015) {
  if (edgeDist < -aa) return { r: 0, g: 0, b: 0, a: 0 };
  const alpha = edgeDist < 0 ? Math.round(255 * ((edgeDist + aa) / aa)) : 255;
  // interior darkening
  const inner = clamp(1 - edgeDist * 1.5, 0, 1);
  // noise variation
  const n = hash(Math.round(x), Math.round(y)) * 0.12 - 0.06;
  const t = clamp(inner + n, 0, 1);
  const r = Math.round(lerp(r0, r1, t));
  const g = Math.round(lerp(g0, g1, t));
  const b = Math.round(lerp(b0, b1, t));
  return { r, g, b, a: alpha };
}

function makePixels(fn) {
  const buf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const { r, g, b, a } = fn(x + 0.5, y + 0.5);
      const off = (y * W + x) * 4;
      buf[off] = r; buf[off + 1] = g; buf[off + 2] = b; buf[off + 3] = a;
    }
  }
  return buf;
}

// Shared colours
const MED_GREEN   = { r0:0x4a, g0:0x7c, b0:0x2a, r1:0x1e, g1:0x3c, b1:0x0e };
const DARK_GREEN  = { r0:0x2d, g0:0x5a, b0:0x1a, r1:0x10, g1:0x28, b1:0x08 };
const LIGHT_GREEN = { r0:0x68, g0:0x9e, b0:0x30, r1:0x28, g1:0x5a, b1:0x10 };
const AUTUMN_GREEN= { r0:0x52, g0:0x7a, b0:0x22, r1:0x22, g1:0x48, b1:0x08 };
const YELL_GREEN  = { r0:0x78, g0:0xa0, b0:0x28, r1:0x38, g1:0x60, b1:0x10 };
const TRUNK       = { r:0x5c, g:0x3a, b:0x1a };

function trunkAlpha(px, py, trunkW, trunkBot, trunkTop) {
  if (py < trunkTop || py > trunkBot) return false;
  return Math.abs(px - W / 2) < trunkW;
}

function trunkPixel(px, py) {
  const n = hash(Math.round(px), Math.round(py)) * 20 - 10;
  return { r: TRUNK.r + n, g: TRUNK.g + n / 2, b: TRUNK.b, a: 255 };
}

// ---------------------------------------------------------------------------
// Archetype draw functions
// ---------------------------------------------------------------------------

function drawLaceMaple(px, py) {
  const nx = (px - W / 2) / (W * 0.42);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.20) {
    return trunkAlpha(px, py, W * 0.065, H * 0.9, H * 0.78) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.20) / 0.80;
  const spread = 0.32 + Math.sin(cy * Math.PI) * 0.58;
  const lobes = spread + 0.10 * Math.sin(nx * 8 + cy * 3) + 0.07 * Math.cos(nx * 5 - cy * 4);
  const edgeDist = lobes - Math.abs(nx);
  return shadedGreen(AUTUMN_GREEN, edgeDist, px, py);
}

function drawBroadOak(px, py) {
  const nx = (px - W / 2) / (W * 0.46);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.22) {
    return trunkAlpha(px, py, W * 0.085, H * 0.9, H * 0.74) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.22) / 0.78;
  // Wide rounded crown: ellipse-ish with slight lumpiness
  const spread = 0.28 + Math.sin(cy * Math.PI) * 0.68;
  const lumps = spread + 0.05 * Math.sin(nx * 6 + cy * 2);
  const edgeDist = lumps - Math.abs(nx);
  return shadedGreen(MED_GREEN, edgeDist, px, py);
}

function drawOpenCanopy(px, py) {
  const nx = (px - W / 2) / (W * 0.44);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.18) {
    return trunkAlpha(px, py, W * 0.055, H * 0.9, H * 0.78) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.18) / 0.82;
  // Airy canopy: smaller, irregular clusters
  const spread = 0.22 + Math.sin(cy * Math.PI) * 0.44;
  const airy = spread + 0.09 * Math.sin(nx * 10 + cy * 5) + 0.07 * Math.cos(nx * 7 - cy * 3);
  // Add "holes" for airy look
  const hole = 0.04 * Math.sin(nx * 15 + cy * 8);
  const edgeDist = airy - Math.abs(nx) - hole;
  return shadedGreen(YELL_GREEN, edgeDist, px, py);
}

function drawOrnamentalFlower(px, py) {
  const nx = (px - W / 2) / (W * 0.38);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.20) {
    return trunkAlpha(px, py, W * 0.055, H * 0.9, H * 0.78) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.20) / 0.80;
  const spread = 0.25 + Math.sin(cy * Math.PI) * 0.55;
  const lobes = spread + 0.07 * Math.sin(nx * 7 + cy * 3);
  const edgeDist = lobes - Math.abs(nx);
  if (edgeDist < 0) return { r:0,g:0,b:0,a:0 };
  // Base foliage
  const base = shadedGreen({ r0:0x4a,g0:0x7a,b0:0x28, r1:0x20,g1:0x48,b1:0x10 }, edgeDist, px, py);
  // Overlay bloom dots (pink/white) scattered through upper canopy
  const bx = Math.sin(nx * 18 + cy * 12) * Math.cos(nx * 9 - cy * 7);
  const isBloom = bx > 0.55 && cy > 0.3;
  if (isBloom) {
    const pinkAmt = clamp((bx - 0.55) * 5, 0, 1);
    return { r: Math.round(lerp(base.r, 0xf0, pinkAmt)), g: Math.round(lerp(base.g, 0x88, pinkAmt * 0.4)), b: Math.round(lerp(base.b, 0xb0, pinkAmt * 0.5)), a: base.a };
  }
  return base;
}

function drawFruitTree(px, py) {
  const nx = (px - W / 2) / (W * 0.42);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.20) {
    return trunkAlpha(px, py, W * 0.065, H * 0.9, H * 0.78) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.20) / 0.80;
  // Dense round crown
  const spread = 0.26 + Math.sin(cy * Math.PI) * 0.60;
  const edgeDist = spread - Math.abs(nx);
  if (edgeDist < 0) return { r:0,g:0,b:0,a:0 };
  const base = shadedGreen(MED_GREEN, edgeDist, px, py);
  // Small red fruit dots
  const fx = Math.sin(nx * 20 + cy * 14) * Math.cos(nx * 11 - cy * 9);
  const isFruit = fx > 0.65 && cy > 0.2 && cy < 0.85;
  if (isFruit) {
    const t = clamp((fx - 0.65) * 6, 0, 1);
    return { r: Math.round(lerp(base.r, 0xc0, t)), g: Math.round(lerp(base.g, 0x28, t)), b: Math.round(lerp(base.b, 0x20, t)), a: base.a };
  }
  return base;
}

function drawColumnarCypress(px, py) {
  // Tall narrow column, very dark green, pointed top
  const nx = (px - W / 2) / (W * 0.46);
  const ny = 1 - py / (H * 0.95);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.04) {
    return trunkAlpha(px, py, W * 0.055, H * 0.95, H * 0.92) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.04) / 0.96;
  // Narrow column: width tapers to a point at top
  const colWidth = 0.18 * (1 - cy * cy * 0.5) + 0.03 * Math.sin(cy * 6);
  const edgeDist = colWidth - Math.abs(nx);
  return shadedGreen(DARK_GREEN, edgeDist, px, py);
}

function drawSpreadingCedar(px, py) {
  // Wide layered horizontal branches
  const nx = (px - W / 2) / (W * 0.46);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.15) {
    return trunkAlpha(px, py, W * 0.07, H * 0.9, H * 0.80) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.15) / 0.85;
  // Layered: wider at bottom, narrower at top, with horizontal ripples
  const baseWidth = lerp(0.80, 0.08, cy * cy);
  const layers = baseWidth + 0.06 * Math.cos(cy * 10) * (1 - cy);
  const edgeDist = layers - Math.abs(nx);
  return shadedGreen(DARK_GREEN, edgeDist, px, py);
}

function drawShrubMound(px, py) {
  // Low rounded mound ΓÇö occupies bottom half of canvas
  const nx = (px - W / 2) / (W * 0.44);
  // Mound sits in bottom portion; top of mound at ~40% from bottom
  const groundY = H * 0.98;
  const moundTopY = H * 0.52;
  const ny = 1 - (py - moundTopY) / (groundY - moundTopY);
  if (ny < 0 || ny > 1) return { r:0,g:0,b:0,a:0 };
  // Hemispherical mound
  const spread = Math.sqrt(Math.max(0, 1 - (1 - ny) * (1 - ny))) * 0.75;
  const lumps = spread + 0.06 * Math.sin(nx * 8 + ny * 4);
  const edgeDist = lumps - Math.abs(nx);
  return shadedGreen(MED_GREEN, edgeDist, px, py);
}

function drawClippedHedge(px, py) {
  // Box-shaped or ball-shaped, uniform dark green
  const nx = (px - W / 2) / (W * 0.46);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.10) {
    return trunkAlpha(px, py, W * 0.07, H * 0.9, H * 0.86) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.10) / 0.90;
  // Ball shape: near-perfect sphere silhouette
  const r = 0.56;
  const cx2 = nx * nx;
  const cy2 = (cy - 0.52) * (cy - 0.52) * (1 / (0.52 * 0.52));
  const dist2 = cx2 + cy2;
  const edgeDist = r - Math.sqrt(dist2) * 0.56;
  // Very small noise for "clipped" look (almost flat)
  const noise = hash(Math.round(px), Math.round(py)) * 0.02 - 0.01;
  return shadedGreen({ ...DARK_GREEN, r0: DARK_GREEN.r0 - 5, g0: DARK_GREEN.g0 + 5 }, edgeDist + noise, px, py);
}

function drawDesertSpike(px, py) {
  // Yucca: spiky rosette of gray-green leaves radiating from centre
  const cx = W / 2;
  const groundY = H * 0.95;
  const baseY = H * 0.72; // centre of rosette
  // Trunk/stem: narrow
  if (py > baseY && py < groundY && Math.abs(px - cx) < W * 0.045) {
    const n = hash(Math.round(px), Math.round(py));
    return { r: Math.round(0x6a + n * 10), g: Math.round(0x72 + n * 8), b: Math.round(0x48 + n * 6), a: 255 };
  }
  // Spike test: check if pixel falls inside any spike (8 spikes at angles)
  const spikes = 10;
  const spikeLen = H * 0.30;
  const spikeW = W * 0.038;
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2 + Math.PI * 0.1;
    const dx = px - cx;
    const dy = py - baseY;
    // Rotate into spike-local space
    const along = dx * Math.cos(angle) + dy * Math.sin(angle);
    const perp  = -dx * Math.sin(angle) + dy * Math.cos(angle);
    // Spike: along 0..spikeLen, width tapers
    const taper = clamp(1 - along / spikeLen, 0, 1);
    if (along > 0 && along < spikeLen && Math.abs(perp) < spikeW * taper) {
      const t = along / spikeLen;
      const col = { r: 0x62, g: 0x78, b: 0x44 };
      const n = hash(Math.round(px), Math.round(py));
      return { r: Math.round(col.r + n * 12), g: Math.round(col.g + n * 10), b: Math.round(col.b + n * 8), a: 255 };
    }
  }
  return { r:0,g:0,b:0,a:0 };
}

function drawOrnamentalGrass(px, py) {
  // Fountain of arching grass blades, golden-green
  const cx = W / 2;
  const baseY = H * 0.88;
  const blades = 18;
  for (let i = 0; i < blades; i++) {
    const t0 = i / blades;
    const angle = -Math.PI * 0.65 + t0 * Math.PI * 1.3; // fan out
    // Each blade arcs: parametric x(t) = cx + t*sin(angle)*len, y(t) = baseY - t*cos(angle)*len - droop*t^2
    const len = H * (0.38 + 0.08 * Math.sin(i * 1.3));
    const droop = H * (0.18 + 0.06 * Math.cos(i * 0.9));
    // Test pixel against blade: parameterise blade and find nearest t
    const steps = 60;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const bx = cx + t * Math.sin(angle) * len;
      const by = baseY - t * Math.cos(angle) * len + droop * t * t * len / H;
      const thk = (1 - t) * W * 0.025 + 1;
      const dist = Math.hypot(px - bx, py - by);
      if (dist < thk) {
        const col_t = t;
        const r = Math.round(lerp(0x60, 0x90, col_t));
        const g = Math.round(lerp(0x78, 0xb0, col_t));
        const b = Math.round(lerp(0x18, 0x40, col_t));
        const n = hash(Math.round(px), Math.round(py)) * 0.1;
        return { r: clamp(r + n*30, 0, 255), g: clamp(g + n*30, 0, 255), b: clamp(b + n*20, 0, 255), a: 255 };
      }
    }
  }
  return { r:0,g:0,b:0,a:0 };
}

function drawGroundcover(px, py) {
  // Very low flat mat in bottom quarter, bright green
  const nx = (px - W / 2) / (W * 0.46);
  const groundY = H * 0.98;
  const matTopY = H * 0.75;
  const ny = 1 - (py - matTopY) / (groundY - matTopY);
  if (ny < 0 || ny > 1) return { r:0,g:0,b:0,a:0 };
  // Elliptical mat, slightly lumpy
  const spread = Math.sqrt(Math.max(0, 1 - (1 - ny) * 2.0)) * 0.80;
  const lumps = spread + 0.08 * Math.sin(nx * 10 + ny * 5);
  const edgeDist = lumps - Math.abs(nx);
  return shadedGreen({ r0:0x50,g0:0x9e,b0:0x28, r1:0x20,g1:0x58,b1:0x10 }, edgeDist, px, py);
}

function drawPerennialClump(px, py) {
  // Upright leafy clump, mid-green with colored flower spikes
  const nx = (px - W / 2) / (W * 0.38);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.12) {
    // Ground mass
    const spread = 0.55 + 0.05 * Math.sin(nx * 8);
    return Math.abs(nx) < spread ? shadedGreen(MED_GREEN, spread - Math.abs(nx), px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.12) / 0.88;
  // Upright clump: ellipse, narrower at top
  const spread = lerp(0.50, 0.10, cy) + 0.05 * Math.sin(nx * 7 + cy * 3);
  const edgeDist = spread - Math.abs(nx);
  if (edgeDist < 0) return { r:0,g:0,b:0,a:0 };
  const base = shadedGreen(MED_GREEN, edgeDist, px, py);
  // Flower spikes in upper third: narrow vertical bands of purple/lavender
  if (cy > 0.55) {
    const spike = Math.sin(nx * 25 + 1.0) * Math.sin(nx * 13 - 0.5);
    if (spike > 0.65) {
      const t = clamp((spike - 0.65) * 7, 0, 1);
      return { r: Math.round(lerp(base.r, 0x88, t)), g: Math.round(lerp(base.g, 0x60, t)), b: Math.round(lerp(base.b, 0xc8, t)), a: base.a };
    }
  }
  return base;
}

function drawEdibleBush(px, py) {
  // Medium rounded bush, dense green, berry dots
  const nx = (px - W / 2) / (W * 0.42);
  const ny = 1 - py / H;
  const groundY = H * 0.98;
  const bushTopY = H * 0.35;
  const localNy = 1 - (py - bushTopY) / (groundY - bushTopY);
  if (localNy < 0 || localNy > 1) return { r:0,g:0,b:0,a:0 };
  const spread = Math.sqrt(Math.max(0, localNy * (1 - localNy))) * 1.2 + 0.08 * Math.sin(nx * 7 + localNy * 4);
  const edgeDist = spread - Math.abs(nx);
  if (edgeDist < 0) return { r:0,g:0,b:0,a:0 };
  const base = shadedGreen(MED_GREEN, edgeDist, px, py);
  // Berry dots: small dark blue-purple
  const bx = Math.sin(nx * 22 + localNy * 16) * Math.cos(nx * 13 - localNy * 10);
  const isBerry = bx > 0.68;
  if (isBerry) {
    const t = clamp((bx - 0.68) * 8, 0, 1);
    return { r: Math.round(lerp(base.r, 0x28, t)), g: Math.round(lerp(base.g, 0x1a, t)), b: Math.round(lerp(base.b, 0x88, t)), a: base.a };
  }
  return base;
}

function drawVine(px, py) {
  // Leafy vine mound (trained on invisible trellis): irregular climbing mass
  const nx = (px - W / 2) / (W * 0.44);
  const groundY = H * 0.98;
  const baseY = H * 0.88;
  // Thin stems
  const stemCount = 5;
  for (let i = 0; i < stemCount; i++) {
    const t0 = (i + 0.5) / stemCount;
    const stemX = W * (0.1 + t0 * 0.8);
    const wobble = Math.sin(py / H * 8 + i * 1.4) * W * 0.025;
    if (Math.abs(px - stemX - wobble) < W * 0.018 && py < baseY && py > H * 0.1) {
      const n = hash(Math.round(px), Math.round(py));
      return { r: 0x52 + n*10, g: 0x3a + n*8, b: 0x18, a: 255 };
    }
  }
  // Leaf clusters scattered along stems
  const lxf = Math.sin(nx * 12 + (1 - py / H) * 10) * Math.cos(nx * 7 - (1 - py / H) * 6);
  const isLeaf = lxf > 0.30 && py < baseY && py > H * 0.08;
  if (isLeaf) {
    const t = clamp((lxf - 0.30) * 3.0, 0, 1);
    return shadedGreen(LIGHT_GREEN, t * 0.5, px, py);
  }
  // Ground mound base
  const localNy = 1 - (py - H * 0.75) / (groundY - H * 0.75);
  if (localNy >= 0 && localNy <= 1) {
    const spread = Math.sqrt(Math.max(0, localNy * (1 - localNy))) * 1.1 + 0.06 * Math.sin(nx * 6);
    const edgeDist = spread - Math.abs(nx);
    if (edgeDist >= 0) return shadedGreen(LIGHT_GREEN, edgeDist, px, py);
  }
  return { r:0,g:0,b:0,a:0 };
}

function drawRoundMagnolia(px, py) {
  // Dense round globe, very dark glossy green
  const nx = (px - W / 2) / (W * 0.44);
  const ny = 1 - py / (H * 0.9);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.14) {
    return trunkAlpha(px, py, W * 0.07, H * 0.9, H * 0.82) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.14) / 0.86;
  // Near-perfect dense sphere
  const r = 0.60;
  const dist = Math.sqrt(nx * nx + (cy - 0.50) * (cy - 0.50));
  const edgeDist = r * 0.56 - dist * 0.56;
  // Glossy: add specular highlight near top-right
  const glossX = nx - 0.25;
  const glossY = cy - 0.70;
  const gloss = Math.exp(-(glossX * glossX + glossY * glossY) * 60) * 0.4;
  if (edgeDist < 0) return { r:0,g:0,b:0,a:0 };
  const aa = 0.015;
  const alpha = edgeDist < 0 ? 0 : edgeDist < aa ? Math.round(255 * edgeDist / aa) : 255;
  const inner = clamp(1 - edgeDist * 2.0, 0, 1);
  const n = hash(Math.round(px), Math.round(py)) * 0.08 - 0.04;
  const { r0, g0, b0, r1, g1, b1 } = { r0:0x20, g0:0x48, b0:0x18, r1:0x08, g1:0x20, b1:0x08 };
  const t = clamp(inner + n, 0, 1);
  const gr = Math.round(lerp(r0, r1, t) + gloss * 60);
  const gg = Math.round(lerp(g0, g1, t) + gloss * 80);
  const gb = Math.round(lerp(b0, b1, t) + gloss * 40);
  return { r: clamp(gr,0,255), g: clamp(gg,0,255), b: clamp(gb,0,255), a: alpha };
}

function drawUprightPine(px, py) {
  // Tall pointed conical pine, blue-green layered boughs (ponderosa-pine archetype)
  const PINE_GREEN = { r0:0x2e, g0:0x60, b0:0x48, r1:0x0e, g1:0x2c, b1:0x20 };
  const nx = (px - W / 2) / (W * 0.46);
  const ny = 1 - py / (H * 0.97);
  if (ny < 0) return { r:0,g:0,b:0,a:0 };
  if (ny < 0.05) {
    return trunkAlpha(px, py, W * 0.045, H * 0.97, H * 0.93) ? trunkPixel(px, py) : { r:0,g:0,b:0,a:0 };
  }
  const cy = (ny - 0.05) / 0.95;
  const coneW = 0.30 * (1 - cy) + 0.015;
  const droop = 0.04 * Math.sin(cy * 14) * (1 - cy * 0.6);
  const edgeDist = coneW + droop - Math.abs(nx);
  return shadedGreen(PINE_GREEN, edgeDist, px, py);
}

// ---------------------------------------------------------------------------
// Archetype table
// ---------------------------------------------------------------------------
const ARCHETYPES = [
  { slug: "lace-maple",         fn: drawLaceMaple },
  { slug: "broad-oak",          fn: drawBroadOak },
  { slug: "open-canopy",        fn: drawOpenCanopy },
  { slug: "ornamental-flower",  fn: drawOrnamentalFlower },
  { slug: "fruit-tree",         fn: drawFruitTree },
  { slug: "columnar-cypress",   fn: drawColumnarCypress },
  { slug: "spreading-cedar",    fn: drawSpreadingCedar },
  { slug: "shrub-mound",        fn: drawShrubMound },
  { slug: "clipped-hedge",      fn: drawClippedHedge },
  { slug: "desert-spike",       fn: drawDesertSpike },
  { slug: "ornamental-grass",   fn: drawOrnamentalGrass },
  { slug: "groundcover",        fn: drawGroundcover },
  { slug: "perennial-clump",    fn: drawPerennialClump },
  { slug: "edible-bush",        fn: drawEdibleBush },
  { slug: "vine",               fn: drawVine },
  { slug: "round-magnolia",     fn: drawRoundMagnolia },
  // Plant-id entries for species whose archetype PNGs already exist
  { slug: "leyland-cypress",    fn: drawSpreadingCedar },
  { slug: "ponderosa-pine",     fn: drawUprightPine },
];

const force = process.argv.includes("--force");
for (const { slug, fn } of ARCHETYPES) {
  const outPath = join(root, `public/textures/trees/${slug}/billboard.png`);
  if (!force && existsSync(outPath)) {
    console.log(`skip  ${slug} (already exists; use --force to overwrite)`);
    continue;
  }
  const pixels = makePixels(fn);
  writePng(pixels, outPath);
}
console.log("Done ΓÇö generated", ARCHETYPES.length, "billboards.");

