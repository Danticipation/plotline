#!/usr/bin/env node
/**
 * Generates volumetric billboard PNGs (256x512 RGBA) for each tree archetype.
 * Uses layered foliage-cluster shading: overlapping lit/shadow ellipses give
 * depth and volume vs flat single-color silhouettes.
 *
 * Usage:
 *   node scripts/generate-tree-billboards.mjs            # skip existing
 *   node scripts/generate-tree-billboards.mjs --force    # overwrite all
 */
import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const W = 256;
const H = 512;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const tb = Buffer.from(type); const body = Buffer.concat([tb, data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function writePng(pixels, outPath) {
  const raw = Buffer.alloc((W * H + H) * 4);
  let off = 0;
  for (let y = 0; y < H; y++) {
    raw[off++] = 0;
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4;
      raw[off++] = pixels[s]; raw[off++] = pixels[s+1];
      raw[off++] = pixels[s+2]; raw[off++] = pixels[s+3];
    }
  }
  const comp = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W,0); ihdr.writeUInt32BE(H,4); ihdr[8]=8; ihdr[9]=6;
  mkdirSync(dirname(outPath), { recursive: true });
  createWriteStream(outPath).end(
    Buffer.concat([sig, chunk("IHDR",ihdr), chunk("IDAT",comp), chunk("IEND",Buffer.alloc(0))])
  );
  console.log("wrote", outPath);
}

// Math helpers
function clamp(v,lo,hi){return v<lo?lo:v>hi?hi:v;}
function lerp(a,b,t){return a+t*(b-a);}
function smoothstep(e0,e1,x){const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);}
function hash2(x,y,seed){
  if (seed === undefined) seed = 0;
  let h=((x*1619+y*31337+seed*7919)^0xdeadbeef)>>>0;
  h^=h>>>16; h=Math.imul(h,0x45d9f3b)>>>0; h^=h>>>16;
  return (h&0xffff)/0xffff;
}
function rgb(r,g,b){return {r:Math.round(clamp(r,0,255)),g:Math.round(clamp(g,0,255)),b:Math.round(clamp(b,0,255))};}
function lerpRgb(a,b,t){return rgb(lerp(a.r,b.r,t),lerp(a.g,b.g,t),lerp(a.b,b.b,t));}

// Core renderer: composites layered foliage ellipse clusters with lighting
function renderTree(clusters, lightDir, colors, trunkRect, groundShadow) {
  const buf = new Uint8Array(W * H * 4);

  if (trunkRect) {
    const tx = trunkRect.x, ty = trunkRect.y, tw = trunkRect.w, th = trunkRect.h;
    for (let py = ty; py < ty + th; py++) {
      for (let px = tx; px < tx + tw; px++) {
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const side = (px - tx) / tw;
        const t = 0.4 + side * 0.6;
        const c = lerpRgb(colors.trunkShadow, colors.trunk, t);
        const n = hash2(px, py, 42) * 18 - 9;
        const o = (py * W + px) * 4;
        buf[o]   = clamp(c.r + n, 0, 255);
        buf[o+1] = clamp(c.g + n * 0.6, 0, 255);
        buf[o+2] = clamp(c.b, 0, 255);
        buf[o+3] = 255;
      }
    }
  }

  if (groundShadow) {
    const gcx = groundShadow.cx, gcy = groundShadow.cy;
    const grx = groundShadow.rx, gry = groundShadow.ry;
    for (let py = Math.max(0, gcy - gry); py < Math.min(H, gcy + gry); py++) {
      for (let px = Math.max(0, gcx - grx); px < Math.min(W, gcx + grx); px++) {
        const dx = (px - gcx) / grx, dy = (py - gcy) / gry;
        const d = Math.sqrt(dx*dx + dy*dy);
        if (d >= 1) continue;
        const o = (Math.floor(py) * W + Math.floor(px)) * 4;
        if (buf[o+3] > 0) continue;
        const a = Math.round((1 - d*d) * 55);
        buf[o] = 20; buf[o+1] = 22; buf[o+2] = 15; buf[o+3] = a;
      }
    }
  }

  const sorted = clusters.slice().sort(function(a,b){return a.cy - b.cy;});

  for (let ci = 0; ci < sorted.length; ci++) {
    const cl = sorted[ci];
    const cx = cl.cx, cy = cl.cy, rx = cl.rx, ry = cl.ry;
    const seed = cl.seed !== undefined ? cl.seed : 0;
    const x0 = Math.max(0, Math.floor(cx - rx - 2));
    const x1 = Math.min(W, Math.ceil(cx + rx + 2));
    const y0 = Math.max(0, Math.floor(cy - ry - 2));
    const y1 = Math.min(H, Math.ceil(cy + ry + 2));

    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const dx = (px + 0.5 - cx) / rx;
        const dy = (py + 0.5 - cy) / ry;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist >= 1.05) continue;
        const edgeFade = smoothstep(1.05, 0.80, dist);
        if (edgeFade < 0.01) continue;
        const lx = lightDir.x, ly = lightDir.y;
        const lightDot = clamp(dx * -lx + dy * -ly, -1, 1);
        const litT = lightDot * 0.5 + 0.5;
        const depth = smoothstep(0.95, 0.30, dist);
        const colorT = clamp(litT - depth * 0.42, 0, 1);
        const noise = hash2(px, py, seed) * 0.14 - 0.07;
        const c = lerpRgb(colors.shadow, colors.lit, clamp(colorT + noise, 0, 1));
        const rimT = smoothstep(0.6, 1.0, dist) * smoothstep(-0.1, 0.4, lightDot);
        const fr = clamp(c.r + rimT * 20, 0, 255);
        const fg = clamp(c.g + rimT * 24, 0, 255);
        const fb = clamp(c.b + rimT * 12, 0, 255);
        const alpha = edgeFade;
        const o = (py * W + px) * 4;
        const prevA = buf[o+3] / 255;
        const outA = alpha + prevA * (1 - alpha);
        if (outA < 0.001) continue;
        buf[o]   = Math.round((fr * alpha + buf[o]   * prevA * (1 - alpha)) / outA);
        buf[o+1] = Math.round((fg * alpha + buf[o+1] * prevA * (1 - alpha)) / outA);
        buf[o+2] = Math.round((fb * alpha + buf[o+2] * prevA * (1 - alpha)) / outA);
        buf[o+3] = Math.round(outA * 255);
      }
    }
  }
  return buf;
}

const SUN = { x: -0.6, y: -0.75 };

const BROADLEAF = { lit: rgb(90,148,52), shadow: rgb(28,70,18), trunk: rgb(100,72,48), trunkShadow: rgb(62,42,26) };
const MAPLE     = { lit: rgb(100,140,48), shadow: rgb(32,72,18), trunk: rgb(92,64,44), trunkShadow: rgb(54,36,22) };
const PINE      = { lit: rgb(72,118,72),  shadow: rgb(18,52,28), trunk: rgb(90,64,42), trunkShadow: rgb(54,36,22) };
const CEDAR     = { lit: rgb(60,108,60),  shadow: rgb(16,52,24), trunk: rgb(80,58,38), trunkShadow: rgb(48,32,20) };
const MAGNOLIA  = { lit: rgb(54,100,44),  shadow: rgb(12,48,20), trunk: rgb(90,68,44), trunkShadow: rgb(54,40,24) };

function clusterRow(cy, count, spreadX, ry, rx, seedBase) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const baseCx = W * (0.15 + t * 0.70);
    const jx = (hash2(i, seedBase, 1) - 0.5) * spreadX * 0.4;
    const jy = (hash2(i, seedBase, 2) - 0.5) * ry * 0.5;
    const jrx = rx * (0.75 + hash2(i, seedBase, 3) * 0.5);
    const jry = ry * (0.75 + hash2(i, seedBase, 4) * 0.5);
    out.push({ cx: baseCx + jx, cy: cy + jy, rx: jrx, ry: jry, seed: seedBase + i });
  }
  return out;
}

function buildBroadOak() {
  const cl = [].concat(
    clusterRow(H*0.17, 2, W*0.48, H*0.09, W*0.14, 10),
    clusterRow(H*0.26, 4, W*0.70, H*0.10, W*0.15, 20),
    clusterRow(H*0.36, 5, W*0.78, H*0.11, W*0.15, 30),
    clusterRow(H*0.46, 5, W*0.75, H*0.10, W*0.14, 40),
    clusterRow(H*0.54, 4, W*0.60, H*0.09, W*0.13, 50)
  );
  return { cl, colors: BROADLEAF,
    trunk: { x: Math.round(W*0.44), y: Math.round(H*0.58), w: Math.round(W*0.12), h: Math.round(H*0.37) },
    shadow: { cx: W*0.5, cy: H*0.96, rx: W*0.38, ry: H*0.025 } };
}

function buildUprightPine() {
  const tiers = [
    { cy: H*0.09, count: 1, sx: W*0.07, ry: H*0.052, rx: W*0.068 },
    { cy: H*0.16, count: 2, sx: W*0.17, ry: H*0.057, rx: W*0.090 },
    { cy: H*0.24, count: 3, sx: W*0.28, ry: H*0.060, rx: W*0.100 },
    { cy: H*0.33, count: 3, sx: W*0.34, ry: H*0.063, rx: W*0.108 },
    { cy: H*0.42, count: 4, sx: W*0.42, ry: H*0.063, rx: W*0.110 },
    { cy: H*0.51, count: 4, sx: W*0.46, ry: H*0.063, rx: W*0.115 },
    { cy: H*0.60, count: 4, sx: W*0.44, ry: H*0.058, rx: W*0.108 },
    { cy: H*0.68, count: 3, sx: W*0.34, ry: H*0.052, rx: W*0.098 }
  ];
  const cl = tiers.reduce(function(acc, t, i) {
    return acc.concat(clusterRow(t.cy, t.count, t.sx, t.ry, t.rx, i*10+100));
  }, []);
  return { cl, colors: PINE,
    trunk: { x: Math.round(W*0.46), y: Math.round(H*0.72), w: Math.round(W*0.08), h: Math.round(H*0.24) },
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.19, ry: H*0.016 } };
}

function buildSpreadingCedar() {
  const tiers = [
    { cy: H*0.15, count: 2, sx: W*0.26, ry: H*0.056, rx: W*0.090 },
    { cy: H*0.25, count: 3, sx: W*0.46, ry: H*0.062, rx: W*0.118 },
    { cy: H*0.35, count: 4, sx: W*0.62, ry: H*0.065, rx: W*0.128 },
    { cy: H*0.44, count: 5, sx: W*0.72, ry: H*0.065, rx: W*0.130 },
    { cy: H*0.53, count: 5, sx: W*0.76, ry: H*0.062, rx: W*0.122 },
    { cy: H*0.62, count: 5, sx: W*0.72, ry: H*0.056, rx: W*0.112 }
  ];
  const cl = tiers.reduce(function(acc, t, i) {
    return acc.concat(clusterRow(t.cy, t.count, t.sx, t.ry, t.rx, i*10+200));
  }, []);
  return { cl, colors: CEDAR,
    trunk: { x: Math.round(W*0.46), y: Math.round(H*0.66), w: Math.round(W*0.08), h: Math.round(H*0.30) },
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.34, ry: H*0.020 } };
}

function buildColumnarCypress() {
  const tiers = [
    { cy: H*0.07, count: 1, sx: W*0.06, ry: H*0.046, rx: W*0.055 },
    { cy: H*0.14, count: 2, sx: W*0.10, ry: H*0.052, rx: W*0.058 },
    { cy: H*0.22, count: 2, sx: W*0.11, ry: H*0.054, rx: W*0.062 },
    { cy: H*0.31, count: 2, sx: W*0.11, ry: H*0.054, rx: W*0.062 },
    { cy: H*0.40, count: 2, sx: W*0.11, ry: H*0.054, rx: W*0.062 },
    { cy: H*0.49, count: 2, sx: W*0.11, ry: H*0.054, rx: W*0.060 },
    { cy: H*0.58, count: 2, sx: W*0.10, ry: H*0.052, rx: W*0.058 },
    { cy: H*0.67, count: 2, sx: W*0.09, ry: H*0.048, rx: W*0.055 },
    { cy: H*0.75, count: 1, sx: W*0.07, ry: H*0.044, rx: W*0.052 }
  ];
  const cl = tiers.reduce(function(acc, t, i) {
    return acc.concat(clusterRow(t.cy, t.count, t.sx, t.ry, t.rx, i*10+300));
  }, []);
  return { cl, colors: CEDAR, trunk: null,
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.09, ry: H*0.012 } };
}

function buildRoundMagnolia() {
  const cl = [].concat(
    clusterRow(H*0.22, 2, W*0.38, H*0.11, W*0.14, 400),
    clusterRow(H*0.31, 4, W*0.60, H*0.12, W*0.155, 410),
    clusterRow(H*0.40, 5, W*0.68, H*0.12, W*0.158, 420),
    clusterRow(H*0.49, 5, W*0.66, H*0.12, W*0.152, 430),
    clusterRow(H*0.57, 4, W*0.56, H*0.11, W*0.140, 440)
  );
  return { cl, colors: MAGNOLIA,
    trunk: { x: Math.round(W*0.45), y: Math.round(H*0.63), w: Math.round(W*0.10), h: Math.round(H*0.33) },
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.32, ry: H*0.022 } };
}

function buildLaceMaple() {
  const cl = [].concat(
    clusterRow(H*0.17, 2, W*0.42, H*0.10, W*0.130, 500),
    clusterRow(H*0.26, 4, W*0.62, H*0.11, W*0.140, 510),
    clusterRow(H*0.35, 5, W*0.72, H*0.11, W*0.142, 520),
    clusterRow(H*0.44, 5, W*0.70, H*0.10, W*0.135, 530),
    clusterRow(H*0.52, 3, W*0.54, H*0.09, W*0.120, 540)
  );
  return { cl, colors: MAPLE,
    trunk: { x: Math.round(W*0.44), y: Math.round(H*0.57), w: Math.round(W*0.12), h: Math.round(H*0.39) },
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.34, ry: H*0.022 } };
}

function buildOpenCanopy() {
  const LIGHT = { lit: rgb(102,152,56), shadow: rgb(30,74,20), trunk: rgb(96,70,46), trunkShadow: rgb(58,38,24) };
  const cl = [].concat(
    clusterRow(H*0.18, 2, W*0.44, H*0.09, W*0.120, 600),
    clusterRow(H*0.28, 3, W*0.56, H*0.10, W*0.130, 610),
    clusterRow(H*0.38, 4, W*0.62, H*0.10, W*0.132, 620),
    clusterRow(H*0.47, 3, W*0.52, H*0.09, W*0.120, 630)
  );
  return { cl, colors: LIGHT,
    trunk: { x: Math.round(W*0.45), y: Math.round(H*0.54), w: Math.round(W*0.10), h: Math.round(H*0.42) },
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.28, ry: H*0.018 } };
}

function buildFruitTree() {
  const cl = [].concat(
    clusterRow(H*0.20, 2, W*0.38, H*0.10, W*0.130, 700),
    clusterRow(H*0.29, 3, W*0.54, H*0.11, W*0.140, 710),
    clusterRow(H*0.38, 4, W*0.60, H*0.11, W*0.140, 720),
    clusterRow(H*0.47, 3, W*0.52, H*0.10, W*0.125, 730)
  );
  return { cl, colors: BROADLEAF,
    trunk: { x: Math.round(W*0.44), y: Math.round(H*0.55), w: Math.round(W*0.12), h: Math.round(H*0.41) },
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.28, ry: H*0.018 } };
}

function buildShrubMound() {
  const cl = [].concat(
    clusterRow(H*0.52, 3, W*0.52, H*0.10, W*0.130, 800),
    clusterRow(H*0.60, 4, W*0.64, H*0.11, W*0.140, 810),
    clusterRow(H*0.68, 4, W*0.70, H*0.11, W*0.142, 820),
    clusterRow(H*0.76, 3, W*0.60, H*0.10, W*0.125, 830)
  );
  return { cl, colors: BROADLEAF, trunk: null,
    shadow: { cx: W*0.5, cy: H*0.97, rx: W*0.32, ry: H*0.018 } };
}

const ARCHETYPES = [
  { slug: "_default",          fn: buildBroadOak },
  { slug: "broad-oak",         fn: buildBroadOak },
  { slug: "lace-maple",        fn: buildLaceMaple },
  { slug: "open-canopy",       fn: buildOpenCanopy },
  { slug: "fruit-tree",        fn: buildFruitTree },
  { slug: "ornamental-flower", fn: buildFruitTree },
  { slug: "upright-pine",      fn: buildUprightPine },
  { slug: "spreading-cedar",   fn: buildSpreadingCedar },
  { slug: "columnar-cypress",  fn: buildColumnarCypress },
  { slug: "round-magnolia",    fn: buildRoundMagnolia },
  { slug: "shrub-mound",       fn: buildShrubMound },
];

const force = process.argv.includes("--force");
for (const entry of ARCHETYPES) {
  const outPath = join(root, "public/textures/trees/" + entry.slug + "/billboard.png");
  if (!force && existsSync(outPath)) {
    console.log("skip  " + entry.slug);
    continue;
  }
  const spec = entry.fn();
  const buf = renderTree(spec.cl, SUN, spec.colors, spec.trunk, spec.shadow);
  writePng(buf, outPath);
}
console.log("Done.");
