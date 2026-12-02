import { getPlant } from "@/lib/plants";
import { readPalette } from "@/lib/plan-draw";
import type { Lot, PlantKind, Spot } from "@/lib/types";

export type ElevLayout = {
  w: number;
  h: number;
  horizon: number;
  ground: number;
  basePpm: number;
};

export function elevationLayout(w: number, h: number, lotW: number): ElevLayout {
  return {
    w,
    h,
    horizon: h * 0.34,
    ground: h * 0.88,
    basePpm: (w * 0.78) / Math.max(lotW, 1),
  };
}

export function project(layout: ElevLayout, lotW: number, lotD: number, x: number, y: number) {
  const south = Math.max(0, Math.min(1, y / Math.max(lotD, 1)));
  const sy = layout.horizon + south * (layout.ground - layout.horizon);
  const persp = 0.55 + south * 0.7;
  const ppm = layout.basePpm * persp;
  const sx = layout.w / 2 + (x - lotW / 2) * layout.basePpm * (0.62 + south * 0.5);
  return { sx, sy, ppm, south };
}

export function unproject(layout: ElevLayout, lotW: number, lotD: number, sx: number, sy: number) {
  const span = layout.ground - layout.horizon;
  const south = Math.max(0, Math.min(1, (sy - layout.horizon) / span));
  const y = south * lotD;
  const perspX = layout.basePpm * (0.62 + south * 0.5);
  const x = lotW / 2 + (sx - layout.w / 2) / perspX;
  return { x, y };
}

type ElevColors = {
  ink: string;
  paper: string;
  paperDeep: string;
  moss: string;
  mossDeep: string;
  clay: string;
  muted: string;
  line: string;
};

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [30, 38, 28];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexRgb(a);
  const [br, bg, bb] = hexRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

function lotQuad(layout: ElevLayout, lotW: number, lotD: number) {
  return [
    project(layout, lotW, lotD, 0, lotD),
    project(layout, lotW, lotD, lotW, lotD),
    project(layout, lotW, lotD, lotW, 0),
    project(layout, lotW, lotD, 0, 0),
  ];
}

function traceQuad(ctx: CanvasRenderingContext2D, pts: { sx: number; sy: number }[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (const pt of pts.slice(1)) ctx.lineTo(pt.sx, pt.sy);
  ctx.closePath();
}

function drawSky(ctx: CanvasRenderingContext2D, cssW: number, cssH: number, horizon: number, colors: ElevColors) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 40);
  sky.addColorStop(0, mixHex(colors.paper, "#8eb4c9", 0.55));
  sky.addColorStop(0.55, mixHex(colors.paper, "#b8d4e8", 0.35));
  sky.addColorStop(1, mixHex(colors.paperDeep, colors.paper, 0.4));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cssW, horizon + 48);
}

function drawGroundPlane(
  ctx: CanvasRenderingContext2D,
  layout: ElevLayout,
  lot: Lot,
  colors: ElevColors,
) {
  const pts = lotQuad(layout, lot.widthFt, lot.depthFt);
  traceQuad(ctx, pts);
  const minY = Math.min(...pts.map((p) => p.sy));
  const maxY = Math.max(...pts.map((p) => p.sy));
  const grad = ctx.createLinearGradient(0, minY, 0, maxY);
  grad.addColorStop(0, mixHex(colors.moss, colors.paperDeep, 0.72));
  grad.addColorStop(0.45, mixHex(colors.moss, colors.paper, 0.55));
  grad.addColorStop(1, mixHex(colors.mossDeep, colors.moss, 0.35));
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  traceQuad(ctx, pts);
  ctx.clip();
  ctx.strokeStyle = mixHex(colors.mossDeep, colors.moss, 0.5);
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 1;
  const step = 14;
  for (let i = -maxY; i < layout.w + maxY; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, minY);
    ctx.lineTo(i + (maxY - minY) * 0.6, maxY);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  traceQuad(ctx, pts);
  ctx.strokeStyle = mixHex(colors.ink, colors.mossDeep, 0.35);
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

function spotPoly(layout: ElevLayout, lotW: number, lotD: number, spot: Spot) {
  return [
    project(layout, lotW, lotD, spot.x, spot.y + spot.h),
    project(layout, lotW, lotD, spot.x + spot.w, spot.y + spot.h),
    project(layout, lotW, lotD, spot.x + spot.w, spot.y),
    project(layout, lotW, lotD, spot.x, spot.y),
  ];
}

function drawStructureElevation(
  ctx: CanvasRenderingContext2D,
  pts: { sx: number; sy: number; ppm: number; south: number }[],
  colors: ElevColors,
  camera: boolean,
) {
  const front = pts[0];
  const wallH = Math.max(18, (front.ppm + pts[1].ppm) * 0.5 * 9);
  const roofH = wallH * 0.4;

  const wallTop = [
    { sx: pts[3].sx, sy: pts[3].sy - wallH },
    { sx: pts[2].sx, sy: pts[2].sy - wallH },
    { sx: pts[1].sx, sy: pts[1].sy - wallH },
    { sx: pts[0].sx, sy: pts[0].sy - wallH },
  ];

  ctx.save();
  ctx.globalAlpha = camera ? 0.55 : 1;

  traceQuad(ctx, wallTop);
  traceQuad(ctx, pts);
  const wallGrad = ctx.createLinearGradient(0, front.sy - wallH, 0, front.sy);
  wallGrad.addColorStop(0, mixHex(colors.paperDeep, colors.clay, 0.08));
  wallGrad.addColorStop(0.45, mixHex(colors.paper, colors.paperDeep, 0.2));
  wallGrad.addColorStop(1, mixHex(colors.paperDeep, colors.ink, 0.16));
  ctx.fillStyle = wallGrad;
  ctx.fill("evenodd");

  const ridgeY = wallTop[0].sy - roofH;
  const ridgeMidX = (wallTop[0].sx + wallTop[1].sx) / 2;
  ctx.beginPath();
  ctx.moveTo(wallTop[0].sx, wallTop[0].sy);
  ctx.lineTo(wallTop[1].sx, wallTop[1].sy);
  ctx.lineTo(ridgeMidX, ridgeY);
  ctx.closePath();
  const frontRoof = ctx.createLinearGradient(0, ridgeY, 0, wallTop[0].sy);
  frontRoof.addColorStop(0, mixHex(colors.ink, colors.clay, 0.4));
  frontRoof.addColorStop(1, mixHex(colors.ink, colors.paperDeep, 0.5));
  ctx.fillStyle = frontRoof;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(wallTop[2].sx, wallTop[2].sy);
  ctx.lineTo(wallTop[3].sx, wallTop[3].sy);
  ctx.lineTo((wallTop[2].sx + wallTop[3].sx) / 2, wallTop[2].sy - roofH * 0.72);
  ctx.lineTo((wallTop[0].sx + wallTop[1].sx) / 2, ridgeY);
  ctx.closePath();
  ctx.fillStyle = mixHex(colors.ink, colors.mossDeep, 0.55);
  ctx.fill();

  const winW = Math.max(6, pts[1].ppm * 1.35);
  const winH = Math.max(8, pts[1].ppm * 2.1);
  const winX = (pts[0].sx + pts[1].sx) / 2 - winW / 2;
  const winY = front.sy - wallH * 0.62;
  ctx.fillStyle = mixHex(colors.paper, "#8eb4c9", 0.4);
  ctx.globalAlpha = camera ? 0.4 : 0.82;
  ctx.fillRect(winX, winY, winW, winH);
  ctx.strokeStyle = mixHex(colors.ink, colors.line, 0.55);
  ctx.lineWidth = 0.85;
  ctx.strokeRect(winX + 0.5, winY + 0.5, winW - 1, winH - 1);
  ctx.beginPath();
  ctx.moveTo(winX + winW / 2, winY);
  ctx.lineTo(winX + winW / 2, winY + winH);
  ctx.moveTo(winX, winY + winH / 2);
  ctx.lineTo(winX + winW, winY + winH / 2);
  ctx.stroke();

  ctx.globalAlpha = camera ? 0.65 : 0.82;
  ctx.strokeStyle = mixHex(colors.ink, colors.paper, 0.25);
  ctx.lineWidth = 1;
  traceQuad(ctx, wallTop);
  ctx.stroke();
  traceQuad(ctx, pts);
  ctx.stroke();
  ctx.restore();
}

function drawBedElevation(
  ctx: CanvasRenderingContext2D,
  pts: { sx: number; sy: number }[],
  colors: ElevColors,
  camera: boolean,
) {
  traceQuad(ctx, pts);
  const minY = Math.min(...pts.map((p) => p.sy));
  const maxY = Math.max(...pts.map((p) => p.sy));
  const grad = ctx.createLinearGradient(0, minY, 0, maxY);
  grad.addColorStop(0, mixHex(colors.clay, colors.paperDeep, 0.35));
  grad.addColorStop(1, mixHex(colors.clay, colors.ink, 0.15));
  ctx.globalAlpha = camera ? 0.4 : 0.88;
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = mixHex(colors.clay, colors.ink, 0.25);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawLawnElevation(
  ctx: CanvasRenderingContext2D,
  pts: { sx: number; sy: number }[],
  colors: ElevColors,
  camera: boolean,
) {
  traceQuad(ctx, pts);
  const minY = Math.min(...pts.map((p) => p.sy));
  const maxY = Math.max(...pts.map((p) => p.sy));
  const grad = ctx.createLinearGradient(0, minY, 0, maxY);
  grad.addColorStop(0, mixHex(colors.moss, colors.paper, 0.62));
  grad.addColorStop(1, mixHex(colors.mossDeep, colors.moss, 0.4));
  ctx.globalAlpha = camera ? 0.28 : 0.72;
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  traceQuad(ctx, pts);
  ctx.clip();
  ctx.strokeStyle = colors.mossDeep;
  ctx.globalAlpha = camera ? 0.08 : 0.14;
  for (let i = minY; i < maxY + layoutStep(pts); i += 10) {
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, i);
    ctx.lineTo(pts[1].sx, i);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = mixHex(colors.moss, colors.ink, 0.15);
  ctx.lineWidth = 0.75;
  traceQuad(ctx, pts);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function layoutStep(pts: { sx: number; sy: number }[]) {
  return Math.max(8, (pts[1].sy - pts[0].sy) / 4);
}

function drawSpotElevation(
  ctx: CanvasRenderingContext2D,
  layout: ElevLayout,
  lot: Lot,
  spot: Spot,
  colors: ElevColors,
  camera: boolean,
) {
  const pts = spotPoly(layout, lot.widthFt, lot.depthFt, spot);

  if (spot.kind === "house" || spot.kind === "shop" || spot.kind === "shed") {
    drawStructureElevation(ctx, pts, colors, camera);
    return;
  }
  if (spot.kind === "bed") {
    drawBedElevation(ctx, pts, colors, camera);
    return;
  }
  if (spot.kind === "lawn") {
    drawLawnElevation(ctx, pts, colors, camera);
    return;
  }

  traceQuad(ctx, pts);
  ctx.globalAlpha = camera ? 0.32 : 0.55;
  ctx.fillStyle = spot.kind === "patio" ? colors.paperDeep : spot.kind === "water" ? mixHex(colors.mossDeep, "#4a8ab8", 0.4) : colors.paperDeep;
  ctx.fill();
  ctx.globalAlpha = camera ? 0.55 : 0.75;
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawElevation(
  ctx: CanvasRenderingContext2D,
  lot: Lot,
  cssW: number,
  cssH: number,
  dpr: number,
  selectedId: string | null,
  live: { id: string; x: number; y: number } | null,
  camera: boolean,
  ink: string,
  paper: string,
  moss: string,
  clay: string,
  muted: string,
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const layout = elevationLayout(cssW, cssH, lot.widthFt);
  const theme = readPalette();
  const colors: ElevColors = {
    ink,
    paper,
    paperDeep: theme.paperDeep,
    moss,
    mossDeep: theme.mossDeep,
    clay,
    muted,
    line: theme.line,
  };

  if (!camera) {
    drawSky(ctx, cssW, cssH, layout.horizon, colors);
    ctx.fillStyle = mixHex(colors.paperDeep, colors.paper, 0.5);
    ctx.fillRect(0, layout.horizon + 40, cssW, cssH);
    drawGroundPlane(ctx, layout, lot, colors);
  }

  const spots = [...lot.spots].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  for (const spot of spots) {
    drawSpotElevation(ctx, layout, lot, spot, colors, camera);
  }

  const plants = lot.placed
    .map((placed) => {
      const plant = getPlant(placed.plantId);
      const pos = live?.id === placed.id ? live : placed;
      return plant ? { placed, plant, pos } : null;
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => a.pos.y - b.pos.y);

  for (const row of plants) {
    const p = project(layout, lot.widthFt, lot.depthFt, row.pos.x, row.pos.y);
    drawSilhouette(
      ctx,
      row.plant.kind,
      p.sx,
      p.sy,
      row.plant.heightFt * p.ppm,
      row.plant.spreadFt * p.ppm,
      colors,
      camera,
      row.placed.id === selectedId,
    );
    if (row.placed.id === selectedId) {
      ctx.fillStyle = ink;
      ctx.font = "600 13px Outfit, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(row.plant.name, p.sx, p.sy - row.plant.heightFt * p.ppm - 8);
    }
  }

  if (!camera) {
    const feet = project(layout, lot.widthFt, lot.depthFt, lot.widthFt * 0.12, lot.depthFt * 0.96);
    drawFigure(ctx, feet.sx, feet.sy, feet.ppm, colors);
    ctx.fillStyle = muted;
    ctx.font = "500 12px Outfit, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("6 ft", feet.sx + 14, feet.sy - 6 * feet.ppm * 0.5);
  }

  return layout;
}

function drawCanopyShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spread: number,
  colors: ElevColors,
) {
  ctx.save();
  ctx.fillStyle = mixHex(colors.ink, colors.mossDeep, 0.55);
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.ellipse(x, y + 2, spread * 0.42, Math.max(3, spread * 0.1), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  kind: PlantKind,
  x: number,
  y: number,
  height: number,
  spread: number,
  colors: ElevColors,
  camera: boolean,
  selected: boolean,
) {
  const fillLight = mixHex(colors.moss, colors.paper, 0.38);
  const fillMid = mixHex(colors.moss, colors.mossDeep, 0.25);
  const fillDark = mixHex(colors.mossDeep, colors.ink, 0.2);
  const stroke = selected ? colors.clay : mixHex(colors.ink, colors.mossDeep, 0.35);

  if (!camera) drawCanopyShadow(ctx, x, y, spread, colors);

  ctx.save();
  ctx.globalAlpha = camera ? 0.78 : 0.94;
  ctx.lineWidth = selected ? 2 : 1.1;
  ctx.strokeStyle = stroke;

  if (kind === "evergreen") {
    const layers = 3;
    for (let layer = 0; layer < layers; layer++) {
      const t = layer / (layers - 1);
      const h = height * (1 - t * 0.28);
      const w = spread * (1 - t * 0.22);
      const base = y - height * t * 0.18;
      ctx.fillStyle = layer === 0 ? fillDark : layer === 1 ? fillMid : fillLight;
      ctx.beginPath();
      ctx.moveTo(x, base - h);
      ctx.lineTo(x + w / 2, base);
      ctx.lineTo(x - w / 2, base);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === "grass") {
    ctx.fillStyle = fillMid;
    const blades = Math.max(5, Math.floor(spread / 6));
    ctx.beginPath();
    for (let i = 0; i < blades; i++) {
      const bx = x - spread / 2 + (spread * i) / Math.max(1, blades - 1);
      const tip = bx + spread * 0.03 * (i % 2 === 0 ? 1 : -1);
      ctx.moveTo(bx, y);
      ctx.quadraticCurveTo(bx + spread * 0.02, y - height * 0.5, tip, y - height * (0.65 + (i % 3) * 0.1));
    }
    ctx.stroke();
    ctx.globalAlpha *= 0.35;
    ctx.fillStyle = fillLight;
    ctx.beginPath();
    ctx.ellipse(x, y - height * 0.2, spread / 2, height * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "ground") {
    const grad = ctx.createRadialGradient(x, y - height * 0.35, 0, x, y - height * 0.2, spread / 2);
    grad.addColorStop(0, fillLight);
    grad.addColorStop(0.65, fillMid);
    grad.addColorStop(1, fillDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y - height * 0.28, spread / 2, Math.max(5, height * 0.85), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === "shrub" || kind === "perennial") {
    const grad = ctx.createRadialGradient(x, y - height * 0.5, spread * 0.08, x, y - height * 0.45, spread / 2);
    grad.addColorStop(0, fillLight);
    grad.addColorStop(0.55, fillMid);
    grad.addColorStop(1, fillDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y - height * 0.45, spread / 2, height * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - spread * 0.18, y - height * 0.35, spread * 0.28, height * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const trunkW = Math.max(2, spread * 0.07);
    ctx.fillStyle = mixHex(colors.clay, colors.ink, 0.55);
    ctx.fillRect(x - trunkW / 2, y - height * 0.38, trunkW, height * 0.38);
    const grad = ctx.createRadialGradient(x, y - height * 0.68, spread * 0.05, x, y - height * 0.62, spread / 2);
    grad.addColorStop(0, fillLight);
    grad.addColorStop(0.5, fillMid);
    grad.addColorStop(1, fillDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y - height * 0.64, spread / 2, height * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - spread * 0.22, y - height * 0.58, spread * 0.32, height * 0.28, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawFigure(ctx: CanvasRenderingContext2D, x: number, y: number, ppm: number, colors: ElevColors) {
  const h = 6 * ppm;
  const skin = mixHex(colors.paperDeep, colors.clay, 0.12);
  const cloth = mixHex(colors.ink, colors.mossDeep, 0.65);
  ctx.save();
  ctx.fillStyle = mixHex(colors.ink, colors.mossDeep, 0.7);
  ctx.globalAlpha = 0.12;
  ctx.beginPath();
  ctx.ellipse(x, y + 2, h * 0.14, h * 0.04, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const headR = Math.max(3, h * 0.09);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x, y - h + headR * 0.9, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = mixHex(colors.ink, colors.muted, 0.4);
  ctx.lineWidth = Math.max(0.75, ppm * 0.04);
  ctx.stroke();

  const shoulderY = y - h * 0.76;
  const hipY = y - h * 0.42;
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.14, shoulderY);
  ctx.lineTo(x + h * 0.14, shoulderY);
  ctx.lineTo(x + h * 0.11, hipY);
  ctx.lineTo(x - h * 0.11, hipY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = mixHex(colors.ink, colors.muted, 0.35);
  ctx.lineWidth = Math.max(1.1, ppm * 0.05);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, shoulderY);
  ctx.lineTo(x, hipY);
  ctx.moveTo(x, shoulderY + h * 0.08);
  ctx.lineTo(x - h * 0.17, hipY + h * 0.02);
  ctx.moveTo(x, shoulderY + h * 0.08);
  ctx.lineTo(x + h * 0.17, hipY + h * 0.02);
  ctx.moveTo(x, hipY);
  ctx.lineTo(x - h * 0.1, y);
  ctx.moveTo(x, hipY);
  ctx.lineTo(x + h * 0.1, y);
  ctx.stroke();
  ctx.restore();
}

export function hitElevation(lot: Lot, layout: ElevLayout, sx: number, sy: number, live: { id: string; x: number; y: number } | null) {
  let found: string | null = null;
  const plants = [...lot.placed].sort((a, b) => a.y - b.y);
  for (const placed of plants) {
    const plant = getPlant(placed.plantId);
    if (!plant) continue;
    const pos = live?.id === placed.id ? live : placed;
    const p = project(layout, lot.widthFt, lot.depthFt, pos.x, pos.y);
    const height = plant.heightFt * p.ppm;
    const spread = plant.spreadFt * p.ppm;
    if (sx >= p.sx - spread / 2 && sx <= p.sx + spread / 2 && sy >= p.sy - height && sy <= p.sy + 8) {
      found = placed.id;
    }
  }
  return found;
}