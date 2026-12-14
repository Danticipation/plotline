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

function drawSpot(ctx: CanvasRenderingContext2D, view: View, spot: Spot, colors: Palette, selected: boolean) {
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
    ctx.fillStyle = `${colors.paperDeep}dd`;
    ctx.fillRect(a.sx, a.sy, w, h);
    ctx.fillStyle = `${colors.ink}55`;
    const step = 7;
    let seed = Math.round(spot.x * 31 + spot.y * 57 + spot.w * 7 + spot.h * 13);
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let gy = a.sy + step / 2; gy < a.sy + h; gy += step) {
      for (let gx = a.sx + step / 2; gx < a.sx + w; gx += step) {
        ctx.globalAlpha = 0.25 + rand() * 0.4;
        ctx.beginPath();
        ctx.arc(gx + (rand() - 0.5) * 3, gy + (rand() - 0.5) * 3, 0.8 + rand() * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    ctx.strokeStyle = `${colors.ink}55`;
    ctx.lineWidth = 0.9;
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
    ctx.strokeStyle = `${colors.mossDeep}55`;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1;
    for (let i = -h; i < w + h; i += 7) {
      ctx.beginPath();
      ctx.moveTo(a.sx + i, a.sy);
      ctx.lineTo(a.sx + i + h * 0.65, a.sy + h);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = colors.moss;
    for (let j = 0; j < h; j += 11) {
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy + j);
      ctx.lineTo(a.sx + w, a.sy + j);
      ctx.stroke();
    }
    ctx.restore();
  } else if (spot.kind === "bed") {
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = mulchGradient(ctx, a.sx, a.sy, w, h, colors);
    roundRect(ctx, a.sx, a.sy, w, h, radius);
    ctx.fill();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = colors.clay;
    for (let row = 6; row < h; row += 9) {
      for (let col = 5; col < w; col += 14) {
        ctx.beginPath();
        ctx.arc(a.sx + col, a.sy + row + (col % 3), 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } else if (spot.kind === "patio") {
    ctx.fillStyle = colors.paperDeep;
    ctx.fillRect(a.sx, a.sy, w, h);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    const step = 14;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(a.sx + x, a.sy);
      ctx.lineTo(a.sx + x, a.sy + h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy + y);
      ctx.lineTo(a.sx + w, a.sy + y);
      ctx.stroke();
    }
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
  ctx.strokeStyle = selected ? colors.clay : `${colors.ink}99`;
  ctx.lineWidth = selected ? 2 : 0.9;
  roundRect(ctx, a.sx + 0.5, a.sy + 0.5, w - 1, h - 1, radius);
  ctx.stroke();
  if (w > 46 && h > 18) {
    ctx.fillStyle = isBuildingKind(spot.kind) ? colors.paper : colors.ink;
    ctx.font = "500 12px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(spot.name, a.sx + w / 2, a.sy + Math.min(h / 2, 16));
  }
  ctx.restore();
}

function drawKindMark(ctx: CanvasRenderingContext2D, kind: PlantKind, r: number) {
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
) {
  const c = worldToScreen(view, x, y);
  const r = Math.max(3, (plant.spreadFt / 2) * view.ppm);
  const archetype = plantArchetype(plant);
  ctx.save();
  ctx.translate(c.sx, c.sy);
  const canopy = ctx.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.08, 0, 0, r);
  canopy.addColorStop(0, `${colors.moss}70`);
  canopy.addColorStop(0.55, `${colors.moss}38`);
  canopy.addColorStop(1, `${colors.mossDeep}24`);
  ctx.fillStyle = canopy;
  canopyOutline(ctx, archetype, r);
  ctx.fill();
  ctx.strokeStyle = `${colors.mossDeep}99`;
  ctx.lineWidth = selected ? 1.75 : 1.15;
  ctx.stroke();
  ctx.fillStyle = colors.mossDeep;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.5, r * 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = `${colors.ink}bb`;
  ctx.lineWidth = 1;
  drawKindMark(ctx, plant.kind, r);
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
  ctx.beginPath();
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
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

  for (const spot of lot.spots) drawSpot(ctx, view, spotRect(spot, model.liveSpot), colors, model.selected?.kind === "spot" && model.selected.id === spot.id);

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
    const advice = adviseAt(plant.id, pos.x, pos.y, lot, placed.id);
    drawPlant(
      ctx,
      view,
      plant,
      pos.x,
      pos.y,
      colors,
      model.selected?.kind === "plant" && model.selected.id === placed.id,
      advice?.verdict ?? null,
    );
  }

  if (model.preview) {
    const plant = getPlant(model.preview.plantId);
    if (plant) {
      const advice = adviseAt(plant.id, model.preview.x, model.preview.y, lot);
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawPlant(ctx, view, plant, model.preview.x, model.preview.y, colors, true, advice?.verdict ?? null);
      ctx.restore();
    }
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
