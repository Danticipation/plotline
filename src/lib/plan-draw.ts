import { adviseAt } from "@/lib/advice";
import { FT_PER_M } from "@/lib/format";
import { plantArchetype, type PlantArchetype } from "@/lib/plant-archetypes";
import { getPlant, type Plant } from "@/lib/plants";
import { isBuildingKind, type Lot, PlantKind, Selection, Spot, SpotKind, Unit, Verdict } from "@/lib/types";

export type View = { ppm: number; ox: number; oy: number };

export type PreviewPlant = { plantId: string; x: number; y: number };

export type DrawModel = {
  lot: Lot;
  unit: Unit;
  cssW: number;
  cssH: number;
  dpr: number;
  zoom: number;
  panX: number;
  panY: number;
  selected: Selection;
  livePlant: { id: string; x: number; y: number } | null;
  liveSpot: { id: string; x: number; y: number } | null;
  preview: PreviewPlant | null;
  draft: { kind: SpotKind; x: number; y: number; w: number; h: number } | null;
  touchLift?: boolean;
};

type Palette = {
  paper: string;
  paperDeep: string;
  ink: string;
  muted: string;
  line: string;
  moss: string;
  mossDeep: string;
  clay: string;
};

let palette: Palette | null = null;

export function readPalette(): Palette {
  if (palette) return palette;
  const style = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  palette = {
    paper: pick("--color-paper", "#f3efe6"),
    paperDeep: pick("--color-paper-deep", "#e6dfd0"),
    ink: pick("--color-ink", "#1e261c"),
    muted: pick("--color-muted", "#5e675c"),
    line: pick("--color-line", "#ddd4c4"),
    moss: pick("--color-moss", "#2c6a42"),
    mossDeep: pick("--color-moss-deep", "#1e4a2e"),
    clay: pick("--color-clay", "#c2653a"),
  };
  return palette;
}

export function computeView(cssW: number, cssH: number, lotW: number, lotD: number, zoom: number, panX: number, panY: number): View {
  const padL = 56;
  const padR = 16;
  const padT = 14;
  const padB = 40;
  const availW = Math.max(20, cssW - padL - padR);
  const availH = Math.max(20, cssH - padT - padB);
  const ppm = Math.min(availW / Math.max(lotW, 1), availH / Math.max(lotD, 1)) * zoom;
  const ox = padL + (availW - lotW * ppm) / 2 + panX;
  const oy = padT + (availH - lotD * ppm) / 2 + panY;
  return { ppm, ox, oy };
}

export function worldToScreen(view: View, x: number, y: number) {
  return { sx: view.ox + x * view.ppm, sy: view.oy + y * view.ppm };
}

export function screenToWorld(view: View, sx: number, sy: number) {
  return { x: (sx - view.ox) / view.ppm, y: (sy - view.oy) / view.ppm };
}

function spotRect(spot: Spot, live: DrawModel["liveSpot"]) {
  if (live && live.id === spot.id) return { ...spot, x: live.x, y: live.y };
  return spot;
}

type FillPatterns = {
  lawn: CanvasPattern | null;
  gravel: CanvasPattern | null;
  mulch: CanvasPattern | null;
  pavers: CanvasPattern | null;
};

let patternCache: { key: string; patterns: FillPatterns } | null = null;

function makeTile(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext("2d");
  if (!ctx) return null;
  draw(ctx, size);
  return tile;
}

function tileHash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function ensurePatterns(ctx: CanvasRenderingContext2D, colors: Palette): FillPatterns {
  const key = `${colors.moss}|${colors.mossDeep}|${colors.clay}|${colors.paperDeep}|${colors.line}|${colors.ink}`;
  if (patternCache?.key === key) return patternCache.patterns;
  const create = (tile: HTMLCanvasElement | null) => (tile ? ctx.createPattern(tile, "repeat") : null);

  const lawnTile = makeTile(32, (c, size) => {
    c.clearRect(0, 0, size, size);
    c.fillStyle = `${colors.moss}26`;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = `${colors.mossDeep}33`;
    c.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 10) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + size * 0.65, size);
      c.stroke();
    }
    c.fillStyle = `${colors.moss}55`;
    for (let i = 0; i < 26; i++) {
      const x = tileHash(i, 1) * size;
      const y = tileHash(i, 2) * size;
      c.fillRect(x, y, 1, 3);
    }
  });

  const gravelTile = makeTile(40, (c, size) => {
    c.clearRect(0, 0, size, size);
    c.fillStyle = `${colors.paperDeep}dd`;
    c.fillRect(0, 0, size, size);
    c.fillStyle = `${colors.ink}66`;
    for (let i = 0; i < 90; i++) {
      const r = 0.6 + tileHash(i, 3) * 1.3;
      c.globalAlpha = 0.2 + tileHash(i, 4) * 0.45;
      c.beginPath();
      c.arc(tileHash(i, 5) * size, tileHash(i, 6) * size, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  });

  const mulchTile = makeTile(36, (c, size) => {
    c.clearRect(0, 0, size, size);
    c.fillStyle = `${colors.clay}aa`;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = `${colors.ink}33`;
    c.lineWidth = 1;
    for (let i = 0; i < 34; i++) {
      const x = tileHash(i, 7) * size;
      const y = tileHash(i, 8) * size;
      const len = 2 + tileHash(i, 9) * 4;
      const a = tileHash(i, 10) * Math.PI;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.stroke();
    }
  });

  const paverTile = makeTile(32, (c, size) => {
    c.clearRect(0, 0, size, size);
    c.fillStyle = colors.paperDeep;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = colors.line;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0.5, 0);
    c.lineTo(0.5, size);
    c.moveTo(0, 0.5);
    c.lineTo(size, 0.5);
    c.stroke();
  });

  const patterns: FillPatterns = {
    lawn: create(lawnTile),
    gravel: create(gravelTile),
    mulch: create(mulchTile),
    pavers: create(paverTile),
  };
  patternCache = { key, patterns };
  return patterns;
}

const accentCache = new Map<PlantArchetype, string>();

/** Species-tinted symbol colors keyed by plant archetype. */
export function plantAccent(archetype: PlantArchetype): string {
  const cached = accentCache.get(archetype);
  if (cached) return cached;
  let color: string;
  switch (archetype) {
    case "upright-pine":
    case "spreading-cedar":
    case "columnar-cypress":
      color = "#2f5d3a";
      break;
    case "desert-spike":
      color = "#7d8f5c";
      break;
    case "ornamental-flower":
      color = "#a8506c";
      break;
    case "ornamental-grass":
      color = "#9c8546";
      break;
    case "clipped-hedge":
      color = "#3f7a4c";
      break;
    case "groundcover":
      color = "#4c7d62";
      break;
    case "broad-oak":
    case "open-canopy":
    case "round-magnolia":
      color = "#356d45";
      break;
    case "lace-maple":
    case "fruit-tree":
      color = "#5f7f3c";
      break;
    default:
      color = "#2c6a42";
  }
  accentCache.set(archetype, color);
  return color;
}

type AdviceCacheEntry = { sig: string; verdict: Verdict | null };
const adviceCache = new WeakMap<Lot, Map<string, AdviceCacheEntry>>();

function cachedVerdict(lot: Lot, plantId: string, placedId: string, x: number, y: number): Verdict | null {
  let lotCache = adviceCache.get(lot);
  if (!lotCache) {
    lotCache = new Map();
    adviceCache.set(lot, lotCache);
  }
  const sig = `${plantId}|${x.toFixed(2)}|${y.toFixed(2)}`;
  const hit = lotCache.get(placedId);
  if (hit && hit.sig === sig) return hit.verdict;
  const verdict = adviseAt(plantId, x, y, lot, placedId)?.verdict ?? null;
  lotCache.set(placedId, { sig, verdict });
  return verdict;
}

function mulchGradient(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colors: Palette) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.2, y + h);
  g.addColorStop(0, `${colors.clay}cc`);
  g.addColorStop(0.55, `${colors.clay}99`);
  g.addColorStop(1, `${colors.ink}55`);
  return g;
}

function lawnFill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colors: Palette) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `${colors.moss}44`);
  g.addColorStop(1, `${colors.mossDeep}55`);
  return g;
}

function drawSpot(ctx: CanvasRenderingContext2D, view: View, spot: Spot, colors: Palette, selected: boolean, patterns: FillPatterns) {
  const a = worldToScreen(view, spot.x, spot.y);
  const w = spot.w * view.ppm;
  const h = spot.h * view.ppm;
  const radius = Math.min(6, Math.min(w, h) * 0.08);
  ctx.save();
  if (isBuildingKind(spot.kind)) {
    const g = ctx.createLinearGradient(a.sx, a.sy, a.sx + w, a.sy + h);
    if (spot.kind === "house") {
      g.addColorStop(0, `${colors.paperDeep}ee`);
      g.addColorStop(0.5, `${colors.line}dd`);
      g.addColorStop(1, `${colors.ink}dd`);
    } else if (spot.kind === "shop") {
      g.addColorStop(0, `${colors.muted}ee`);
      g.addColorStop(0.55, `${colors.ink}bb`);
      g.addColorStop(1, `${colors.ink}dd`);
    } else {
      g.addColorStop(0, `${colors.paper}ee`);
      g.addColorStop(0.6, `${colors.paperDeep}cc`);
      g.addColorStop(1, `${colors.line}aa`);
    }
    ctx.globalAlpha = spot.kind === "shed" ? 0.9 : 0.94;
    ctx.fillStyle = g;
    roundRect(ctx, a.sx, a.sy, w, h, Math.min(4, radius));
    ctx.fill();
    ctx.strokeStyle = spot.kind === "shop" ? `${colors.ink}88` : `${colors.ink}55`;
    ctx.lineWidth = spot.kind === "shop" ? 1.4 : 0.9;
    roundRect(ctx, a.sx + 0.5, a.sy + 0.5, w - 1, h - 1, Math.min(4, radius));
    ctx.stroke();
    if (spot.kind === "house") {
      const ridgeY = a.sy + h * 0.22;
      ctx.strokeStyle = `${colors.ink}99`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a.sx + w * 0.08, ridgeY + h * 0.08);
      ctx.lineTo(a.sx + w / 2, ridgeY);
      ctx.lineTo(a.sx + w * 0.92, ridgeY + h * 0.08);
      ctx.stroke();
      ctx.fillStyle = `${colors.ink}28`;
      const winW = Math.max(6, w * 0.1);
      const winH = Math.max(5, h * 0.12);
      ctx.fillRect(a.sx + w * 0.18, a.sy + h * 0.48, winW, winH);
      ctx.fillRect(a.sx + w * 0.7, a.sy + h * 0.48, winW, winH);
      ctx.fillStyle = `${colors.ink}44`;
      ctx.fillRect(a.sx + w * 0.44, a.sy + h * 0.58, Math.max(7, w * 0.12), Math.max(10, h * 0.28));
    } else if (spot.kind === "shop") {
      ctx.fillStyle = `${colors.ink}66`;
      ctx.fillRect(a.sx + w * 0.12, a.sy + h * 0.12, w * 0.76, h * 0.1);
      ctx.fillStyle = `${colors.ink}40`;
      ctx.fillRect(a.sx + w * 0.22, a.sy + h * 0.42, w * 0.56, h * 0.42);
    } else if (spot.kind === "shed") {
      ctx.fillStyle = `${colors.ink}33`;
      ctx.fillRect(a.sx + w * 0.38, a.sy + h * 0.52, w * 0.24, h * 0.32);
    }
    ctx.globalAlpha = 1;
  } else if (spot.kind === "gravel") {
    ctx.save();
    roundRect(ctx, a.sx, a.sy, w, h, Math.min(3, radius * 0.6));
    ctx.clip();
    ctx.fillStyle = patterns.gravel ?? `${colors.paperDeep}dd`;
    ctx.fillRect(a.sx, a.sy, w, h);
    ctx.restore();
    ctx.strokeStyle = `${colors.ink}55`;
    ctx.lineWidth = 1.2;
    roundRect(ctx, a.sx + 0.5, a.sy + 0.5, w - 1, h - 1, Math.min(3, radius * 0.6));
    ctx.stroke();
  } else if (spot.kind === "driveway") {
    ctx.fillStyle = `${colors.ink}cc`;
    roundRect(ctx, a.sx, a.sy, w, h, Math.min(3, radius * 0.6));
    ctx.fill();
    ctx.strokeStyle = `${colors.paperDeep}55`;
    ctx.lineWidth = 1;
    const stripeStep = Math.max(10, Math.min(18, Math.min(w, h) * 0.22));
    ctx.globalAlpha = 0.2;
    for (let sy = stripeStep; sy < h; sy += stripeStep) {
      ctx.beginPath();
      ctx.moveTo(a.sx + 2, a.sy + sy);
      ctx.lineTo(a.sx + w - 2, a.sy + sy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (spot.kind === "lawn") {
    ctx.save();
    roundRect(ctx, a.sx, a.sy, w, h, radius);
    ctx.clip();
    ctx.fillStyle = lawnFill(ctx, a.sx, a.sy, w, h, colors);
    ctx.fillRect(a.sx, a.sy, w, h);
    if (patterns.lawn) {
      ctx.fillStyle = patterns.lawn;
      ctx.fillRect(a.sx, a.sy, w, h);
    }
    ctx.restore();
  } else if (spot.kind === "bed") {
    ctx.save();
    roundRect(ctx, a.sx, a.sy, w, h, radius);
    ctx.clip();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = patterns.mulch ?? mulchGradient(ctx, a.sx, a.sy, w, h, colors);
    ctx.fillRect(a.sx, a.sy, w, h);
    ctx.restore();
  } else if (spot.kind === "patio") {
    ctx.save();
    roundRect(ctx, a.sx, a.sy, w, h, Math.min(3, radius * 0.6));
    ctx.clip();
    ctx.fillStyle = colors.paperDeep;
    ctx.fillRect(a.sx, a.sy, w, h);
    if (patterns.pavers) {
      ctx.fillStyle = patterns.pavers;
      ctx.fillRect(a.sx, a.sy, w, h);
    }
    ctx.restore();
  } else if (spot.kind === "path") {
    ctx.strokeStyle = colors.ink;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = Math.max(3, Math.min(w, h) * 0.18);
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    if (w >= h) {
      ctx.moveTo(a.sx, a.sy + h / 2);
      ctx.lineTo(a.sx + w, a.sy + h / 2);
    } else {
      ctx.moveTo(a.sx + w / 2, a.sy);
      ctx.lineTo(a.sx + w / 2, a.sy + h);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  } else if (spot.kind === "water") {
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = `${colors.mossDeep}99`;
    ctx.fillRect(a.sx, a.sy, w, h);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 1;
    for (let y = 6; y < h; y += 8) {
      ctx.beginPath();
      ctx.moveTo(a.sx + 4, a.sy + y + Math.sin(y) * 1.2);
      ctx.bezierCurveTo(a.sx + w * 0.35, a.sy + y - 2, a.sx + w * 0.65, a.sy + y + 2, a.sx + w - 4, a.sy + y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = selected ? colors.clay : spot.kind === "bed" ? `${colors.mossDeep}aa` : `${colors.ink}99`;
  ctx.lineWidth = selected ? 2 : spot.kind === "bed" || !isBuildingKind(spot.kind) ? 1.6 : 0.9;
  roundRect(ctx, a.sx + 0.5, a.sy + 0.5, w - 1, h - 1, radius);
  ctx.stroke();
  if (w > 46 && h > 18) {
    ctx.fillStyle = isBuildingKind(spot.kind) ? colors.paper : colors.ink;
    ctx.font = "500 12px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (view.ppm >= 6) ctx.fillText(spot.name, a.sx + w / 2, a.sy + Math.min(h / 2, 16));
  }
  ctx.restore();
}

function drawKindMark(ctx: CanvasRenderingContext2D, kind: PlantKind, r: number, accent: string) {
  ctx.strokeStyle = accent;
  ctx.beginPath();
  if (kind === "tree") {
    ctx.moveTo(-r * 0.7, 0);
    ctx.lineTo(r * 0.7, 0);
    ctx.moveTo(0, -r * 0.7);
    ctx.lineTo(0, r * 0.7);
  } else if (kind === "evergreen") {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    }
  } else if (kind === "shrub") {
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
  } else if (kind === "perennial") {
    for (const [dx, dy] of [
      [0, 0],
      [-0.35, -0.2],
      [0.35, -0.15],
      [-0.2, 0.35],
      [0.28, 0.32],
    ] as const) {
      ctx.moveTo(dx * r + 1.6, dy * r);
      ctx.arc(dx * r, dy * r, 1.6, 0, Math.PI * 2);
    }
  } else if (kind === "grass") {
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(i * r * 0.18, r * 0.35);
      ctx.lineTo(i * r * 0.18, -r * 0.45);
    }
  } else if (kind === "ground") {
    for (let y = -r * 0.45; y <= r * 0.45; y += Math.max(4, r * 0.28)) {
      ctx.moveTo(-r * 0.55, y);
      ctx.lineTo(r * 0.55, y);
    }
  } else {
    const s = r * 0.28;
    ctx.rect(-s, -s, s * 2, s * 2);
  }
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function canopyOutline(ctx: CanvasRenderingContext2D, archetype: PlantArchetype, r: number) {
  ctx.beginPath();
  if (archetype === "columnar-cypress") {
    ctx.ellipse(0, 0, r * 0.42, r, 0, 0, Math.PI * 2);
    return;
  }
  if (archetype === "upright-pine" || archetype === "spreading-cedar") {
    const lobes = archetype === "upright-pine" ? 10 : 8;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 - Math.PI / 2;
      const rr = r * (i % 2 === 0 ? 1 : 0.74);
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    return;
  }
  if (archetype === "lace-maple" || archetype === "open-canopy" || archetype === "ornamental-flower") {
    const lobes = 7;
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const rr = r * (0.78 + (i % 2) * 0.22);
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.quadraticCurveTo(Math.cos(a - Math.PI / lobes) * r * 0.7, Math.sin(a - Math.PI / lobes) * r * 0.7, x, y);
    }
    ctx.closePath();
    return;
  }
  if (archetype === "clipped-hedge") {
    const s = r * 0.92;
    roundRect(ctx, -s, -s, s * 2, s * 2, s * 0.28);
    return;
  }
  if (archetype === "ornamental-grass" || archetype === "groundcover") {
    ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
    return;
  }
  ctx.arc(0, 0, r, 0, Math.PI * 2);
}

function drawPlant(
  ctx: CanvasRenderingContext2D,
  view: View,
  plant: Plant,
  x: number,
  y: number,
  colors: Palette,
  selected: boolean,
  verdict: Verdict | null,
  northDeg = 0,
) {
  const c = worldToScreen(view, x, y);
  const r = Math.max(3, (plant.spreadFt / 2) * view.ppm);
  const archetype = plantArchetype(plant);
  const accent = plantAccent(archetype);
  ctx.save();
  ctx.translate(c.sx, c.sy);

  // Directional drop shadow offset opposite the sun, tied to lot north.
  const shadowAngle = ((northDeg + 215) * Math.PI) / 180;
  const shDx = Math.cos(shadowAngle) * r * 0.32;
  const shDy = Math.sin(shadowAngle) * r * 0.32;
  ctx.save();
  ctx.translate(shDx, shDy);
  ctx.fillStyle = `${colors.ink}1c`;
  canopyOutline(ctx, archetype, r * 1.02);
  ctx.fill();
  ctx.restore();

  // Outer spread ring for depth.
  ctx.strokeStyle = `${colors.mossDeep}33`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  if (verdict) {
    ctx.save();
    ctx.strokeStyle = verdict === "no" ? colors.clay : verdict === "marginal" ? "#b5852e" : colors.moss;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Multi-lobe canopy: base radial gradient plus a lit inner lobe.
  const canopy = ctx.createRadialGradient(-r * 0.18, -r * 0.24, r * 0.06, 0, 0, r);
  canopy.addColorStop(0, `${accent}d0`);
  canopy.addColorStop(0.55, `${accent}66`);
  canopy.addColorStop(1, `${colors.mossDeep}30`);
  ctx.fillStyle = canopy;
  canopyOutline(ctx, archetype, r);
  ctx.fill();
  const lobeCount = archetype === "clipped-hedge" ? 1 : 3;
  for (let i = 0; i < lobeCount; i++) {
    const a = (i / Math.max(1, lobeCount)) * Math.PI * 2 + 0.6;
    const lx = Math.cos(a) * r * 0.32;
    const ly = Math.sin(a) * r * 0.32;
    const lobe = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 0.5);
    lobe.addColorStop(0, `${accent}55`);
    lobe.addColorStop(1, `${accent}00`);
    ctx.fillStyle = lobe;
    ctx.beginPath();
    ctx.arc(lx, ly, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = `${accent}`;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = selected ? 1.75 : 1.15;
  canopyOutline(ctx, archetype, r);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Trunk dot.
  ctx.fillStyle = colors.mossDeep;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.5, r * 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1;
  drawKindMark(ctx, plant.kind, r, accent);
  if (verdict === "no") {
    ctx.fillStyle = colors.clay;
    ctx.beginPath();
    ctx.arc(r * 0.62, -r * 0.62, Math.max(3.5, Math.min(7, r * 0.16)), 0, Math.PI * 2);
    ctx.fill();
  } else if (verdict === "marginal") {
    ctx.strokeStyle = colors.clay;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(r * 0.62, -r * 0.62, Math.max(3.5, Math.min(7, r * 0.16)), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (selected) {
    ctx.strokeStyle = verdict === "no" ? colors.clay : verdict === "marginal" ? colors.ink : colors.mossDeep;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function dimension(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  label: string,
  colors: Palette,
  vertical: boolean,
) {
  ctx.save();
  ctx.strokeStyle = colors.ink;
  ctx.fillStyle = colors.ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const tick = 4;
  ctx.beginPath();
  if (vertical) {
    ctx.moveTo(x1 - tick, y1);
    ctx.lineTo(x1 + tick, y1);
    ctx.moveTo(x2 - tick, y2);
    ctx.lineTo(x2 + tick, y2);
  } else {
    ctx.moveTo(x1, y1 - tick);
    ctx.lineTo(x1, y1 + tick);
    ctx.moveTo(x2, y2 - tick);
    ctx.lineTo(x2, y2 + tick);
  }
  ctx.stroke();
  ctx.font = "500 12px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  ctx.translate(midX, midY);
  if (vertical) ctx.rotate(-Math.PI / 2);
  const width = ctx.measureText(label).width;
  ctx.fillStyle = colors.paperDeep;
  ctx.fillRect(-width / 2 - 4, -8, width + 8, 16);
  ctx.fillStyle = colors.ink;
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

export function drawPlan(ctx: CanvasRenderingContext2D, model: DrawModel) {
  const colors = readPalette();
  const { cssW, cssH, dpr, lot } = model;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = colors.paperDeep;
  ctx.fillRect(0, 0, cssW, cssH);
  const view = computeView(cssW, cssH, lot.widthFt, lot.depthFt, model.zoom, model.panX, model.panY);
  const origin = worldToScreen(view, 0, 0);
  const far = worldToScreen(view, lot.widthFt, lot.depthFt);
  const lotW = far.sx - origin.sx;
  const lotH = far.sy - origin.sy;
  ctx.save();
  ctx.shadowColor = `${colors.ink}22`;
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = colors.paper;
  roundRect(ctx, origin.sx, origin.sy, lotW, lotH, 4);
  ctx.fill();
  ctx.restore();

  const step = model.unit === "ft" ? 5 : 2 * FT_PER_M;
  const patterns = ensurePatterns(ctx, colors);
  // Minor 1 ft sub-grid only when zoomed in enough to read it.
  if (model.unit === "ft" && view.ppm > 12) {
    ctx.beginPath();
    ctx.strokeStyle = `${colors.line}88`;
    ctx.lineWidth = 0.5;
    for (let x = 1; x <= lot.widthFt + 0.01; x += 1) {
      if (x % 5 === 0) continue;
      const a = worldToScreen(view, x, 0);
      const b = worldToScreen(view, x, lot.depthFt);
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    for (let y = 1; y <= lot.depthFt + 0.01; y += 1) {
      if (y % 5 === 0) continue;
      const a = worldToScreen(view, 0, y);
      const b = worldToScreen(view, lot.widthFt, y);
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = view.ppm > 12 ? 1.2 : 1;
  for (let x = 0; x <= lot.widthFt + 0.01; x += step) {
    const a = worldToScreen(view, x, 0);
    const b = worldToScreen(view, x, lot.depthFt);
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
  }
  for (let y = 0; y <= lot.depthFt + 0.01; y += step) {
    const a = worldToScreen(view, 0, y);
    const b = worldToScreen(view, lot.widthFt, y);
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
  }
  ctx.stroke();

  for (const spot of lot.spots) drawSpot(ctx, view, spotRect(spot, model.liveSpot), colors, model.selected?.kind === "spot" && model.selected.id === spot.id, patterns);

  if (model.draft && model.draft.w > 0 && model.draft.h > 0) {
    const a = worldToScreen(view, model.draft.x, model.draft.y);
    ctx.save();
    ctx.strokeStyle = colors.clay;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(a.sx, a.sy, model.draft.w * view.ppm, model.draft.h * view.ppm);
    ctx.restore();
  }

  ctx.strokeStyle = `${colors.ink}cc`;
  ctx.lineWidth = 1.35;
  roundRect(ctx, origin.sx + 0.5, origin.sy + 0.5, lotW - 1, lotH - 1, 4);
  ctx.stroke();

  for (const placed of lot.placed) {
    const plant = getPlant(placed.plantId);
    if (!plant) continue;
    const pos = model.livePlant?.id === placed.id ? model.livePlant : placed;
    const verdict = cachedVerdict(lot, plant.id, placed.id, pos.x, pos.y);
    drawPlant(
      ctx,
      view,
      plant,
      pos.x,
      pos.y,
      colors,
      model.selected?.kind === "plant" && model.selected.id === placed.id,
      verdict,
      lot.northDeg ?? 0,
    );
  }

  if (model.preview) {
    const plant = getPlant(model.preview.plantId);
    if (plant) {
      const verdict = cachedVerdict(lot, plant.id, "__preview__", model.preview.x, model.preview.y);
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawPlant(ctx, view, plant, model.preview.x, model.preview.y, colors, true, verdict, lot.northDeg ?? 0);
      ctx.restore();
    }
  }

  // Live spacing radii while dragging: dashed clearance rings around nearby woody plants.
  const activePos = model.livePlant ?? model.preview;
  const activePlantId = model.livePlant?.id ?? model.preview?.plantId;
  const activePlant = activePlantId ? getPlant(activePlantId) : null;
  if (activePos && activePlant) {
    const activeR = activePlant.spreadFt / 2;
    const activeCenter = worldToScreen(view, activePos.x, activePos.y);
    for (const other of lot.placed) {
      if (model.livePlant && other.id === model.livePlant.id) continue;
      const otherPlant = getPlant(other.plantId);
      if (!otherPlant) continue;
      const dist = Math.hypot(other.x - activePos.x, other.y - activePos.y);
      const gap = dist - activeR - otherPlant.spreadFt / 2;
      if (gap >= 2) continue;
      const otherCenter = worldToScreen(view, other.x, other.y);
      ctx.save();
      ctx.strokeStyle = gap < 0 ? `${colors.clay}cc` : "#b5852ecc";
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(otherCenter.sx, otherCenter.sy, otherPlant.spreadFt * 0.5 * view.ppm + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(activeCenter.sx, activeCenter.sy);
      ctx.lineTo(otherCenter.sx, otherCenter.sy);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Finger stalk: show where the touch actually is when the plant is lifted above it.
  if (model.touchLift && activePos && !model.preview) {
    const c = worldToScreen(view, activePos.x, activePos.y);
    ctx.save();
    ctx.strokeStyle = `${colors.ink}88`;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(c.sx, c.sy);
    ctx.lineTo(c.sx, c.sy + 44);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(c.sx, c.sy + 44, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawNorth(ctx, origin.sx + 22, origin.sy + 22, colors.ink, colors.paper, lot.northDeg ?? 0);

  const unitLabel = (ft: number) => {
    if (model.unit === "ft") return `${Math.round(ft)} ft`;
    return `${Math.round((ft / FT_PER_M) * 10) / 10} m`;
  };
  dimension(ctx, origin.sx, far.sy + 18, far.sx, far.sy + 18, unitLabel(lot.widthFt), colors, false);
  dimension(ctx, origin.sx - 22, origin.sy, origin.sx - 22, far.sy, unitLabel(lot.depthFt), colors, true);

  if (lot.placed.length === 0 && !model.preview) {
    ctx.fillStyle = colors.muted;
    ctx.font = "500 14px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const cx = (origin.sx + far.sx) / 2;
    const cy = (origin.sy + far.sy) / 2;
    ctx.fillText("Drag a plant onto the lot", cx, cy);
    ctx.font = "400 12px Outfit, sans-serif";
    ctx.fillText("Marks are mature spread, to scale", cx, cy + 18);
  }

  return view;
}

function drawNorth(ctx: CanvasRenderingContext2D, x: number, y: number, ink: string, paper: string, northDeg = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((northDeg * Math.PI) / 180);
  ctx.fillStyle = paper;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(4, 4);
  ctx.lineTo(0, 1.5);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.font = "600 9px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", 0, -14);
  ctx.restore();
}

export function hitPlant(model: DrawModel, view: View, sx: number, sy: number) {
  const { lot } = model;
  for (let i = lot.placed.length - 1; i >= 0; i--) {
    const placed = lot.placed[i];
    const plant = getPlant(placed.plantId);
    const pos = model.livePlant?.id === placed.id ? model.livePlant : placed;
    const center = worldToScreen(view, pos.x, pos.y);
    const r = Math.max(16, ((plant?.spreadFt ?? 4) / 2) * view.ppm);
    if (Math.hypot(sx - center.sx, sy - center.sy) <= r) return placed;
  }
  return null;
}

export function hitSpot(model: DrawModel, x: number, y: number) {
  const { lot } = model;
  for (let i = lot.spots.length - 1; i >= 0; i--) {
    const spot = spotRect(lot.spots[i], model.liveSpot);
    if (x >= spot.x && y >= spot.y && x <= spot.x + spot.w && y <= spot.y + spot.h) return lot.spots[i];
  }
  return null;
}
