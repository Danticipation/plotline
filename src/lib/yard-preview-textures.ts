import {
  CanvasTexture,
  Color,
  EquirectangularReflectionMapping,
  LinearSRGBColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from "@/lib/three";

export function hexToColor(hex: string): Color {
  return new Color(hex);
}

function canvas2d(width: number, height = width): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

function finishAlbedo(canvas: HTMLCanvasElement, repeat: number): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function finishBump(canvas: HTMLCanvasElement, repeat: number): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = LinearSRGBColorSpace;
  return tex;
}

/** Bright turf so lawns separate from gray hardscape, not a dark moss slab. */
export function makeGrassAlbedoTexture(_base: string, _deep: string, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#4f8c45";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1100; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 10 + Math.random() * 24;
    const t = Math.random();
    const r = Math.round(62 + t * 40);
    const g = Math.round(118 + t * 50);
    const b = Math.round(52 + t * 28);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.9)`;
    ctx.lineWidth = 0.7 + Math.random() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - h);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = "#3a6a38";
    ctx.fillRect(Math.random() * size, Math.random() * size, 8 + Math.random() * 12, 4);
  }
  return finishAlbedo(canvas, 10);
}

export function makeGrassBumpTexture(size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const g = 90 + Math.floor(Math.random() * 90);
    ctx.strokeStyle = `rgb(${g},${g},${g})`;
    ctx.lineWidth = 0.8 + Math.random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 2, y - 10 - Math.random() * 16);
    ctx.stroke();
  }
  return finishBump(canvas, 10);
}

export function makeSoilTexture(base: string, accent: string, size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const [br, bg, bb] = hexToColor(base).toArray().map((v) => Math.round(v * 255));
  const [ar, ag, ab] = hexToColor(accent).toArray().map((v) => Math.round(v * 255));
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 28;
    img.data[i] = Math.min(255, Math.max(0, br + n));
    img.data[i + 1] = Math.min(255, Math.max(0, bg + n * 0.85));
    img.data[i + 2] = Math.min(255, Math.max(0, bb + n * 0.7));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, 1 + Math.random() * 3, 0.8 + Math.random() * 2, Math.random(), 0, Math.PI * 2);
    ctx.fill();
  }
  return finishAlbedo(canvas, 6);
}

/** Light poured concrete with aggregate — driveway / walk, not blacktop. */
export function makeConcreteTexture(size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 188 + Math.random() * 28;
    img.data[i] = n;
    img.data[i + 1] = n - 1;
    img.data[i + 2] = n - 4;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 180; i++) {
    const g = 150 + Math.random() * 70;
    ctx.fillStyle = `rgb(${g},${g - 2},${g - 6})`;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 0.6 + Math.random() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = "#9a9c9e";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.33);
  ctx.lineTo(size, size * 0.36);
  ctx.moveTo(size * 0.4, 0);
  ctx.lineTo(size * 0.38, size);
  ctx.stroke();
  return finishAlbedo(canvas, 4);
}

export function makeConcreteBumpTexture(size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#888888";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 220; i++) {
    const g = 70 + Math.floor(Math.random() * 110);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 0.5 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#6a6a6a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.33);
  ctx.lineTo(size, size * 0.36);
  ctx.stroke();
  return finishBump(canvas, 4);
}

export function makePaverTexture(base: string, grout: string, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, size, size);
  const cell = 36;
  const gap = 3;
  for (let y = 0; y < size; y += cell) {
    const rowShift = ((y / cell) % 2) * (cell / 2);
    for (let x = -cell; x < size; x += cell) {
      const n = (Math.random() - 0.5) * 14;
      const [br, bg, bb] = hexToColor(base).toArray().map((v) => Math.round(v * 255 + n));
      ctx.fillStyle = `rgb(${br},${bg},${bb})`;
      ctx.fillRect(x + rowShift + gap, y + gap, cell - gap * 2, cell - gap * 2);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(x + rowShift + gap, y + gap, cell - gap * 2, 3);
      ctx.fillStyle = "rgba(40,30,20,0.12)";
      ctx.fillRect(x + rowShift + gap, y + cell - gap - 2, cell - gap * 2, 2);
    }
  }
  return finishAlbedo(canvas, 4);
}

export function makePaverBumpTexture(size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#9a9a9a";
  ctx.fillRect(0, 0, size, size);
  const cell = 36;
  const gap = 3;
  for (let y = 0; y < size; y += cell) {
    const rowShift = ((y / cell) % 2) * (cell / 2);
    for (let x = -cell; x < size; x += cell) {
      ctx.fillStyle = "#c8c8c8";
      ctx.fillRect(x + rowShift + gap, y + gap, cell - gap * 2, cell - gap * 2);
      ctx.fillStyle = "#505050";
      ctx.fillRect(x + rowShift, y, cell, gap);
      ctx.fillRect(x + rowShift, y, gap, cell);
    }
  }
  return finishBump(canvas, 4);
}

export function makeClapboardTexture(base: string, shadow: string, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const board = 16;
  for (let y = 0; y < size; y += board) {
    ctx.fillStyle = shadow;
    ctx.fillRect(0, y + board - 2, size, 2);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(0, y, size, 2);
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    ctx.fillRect(0, y + 3, size, board - 6);
  }
  return finishAlbedo(canvas, 3);
}

export function makeClapboardBumpTexture(size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#a0a0a0";
  ctx.fillRect(0, 0, size, size);
  const board = 16;
  for (let y = 0; y < size; y += board) {
    ctx.fillStyle = "#e8e8e8";
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = "#404040";
    ctx.fillRect(0, y + board - 2, size, 2);
  }
  return finishBump(canvas, 3);
}

export function makeRoofShingleTexture(size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#4a4e56";
  ctx.fillRect(0, 0, size, size);
  const rowH = 14;
  const tabW = 22;
  for (let y = 0, row = 0; y < size; y += rowH, row++) {
    const shift = (row % 2) * (tabW / 2);
    for (let x = -tabW; x < size; x += tabW) {
      const n = Math.floor((Math.random() - 0.5) * 18);
      ctx.fillStyle = `rgb(${74 + n},${78 + n},${86 + n})`;
      ctx.fillRect(x + shift + 1, y + 1, tabW - 2, rowH - 2);
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.fillRect(x + shift + 1, y + rowH - 3, tabW - 2, 2);
    }
  }
  return finishAlbedo(canvas, 4);
}

export function makeFoliageAlbedoTexture(base: Color, rng: () => number, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const [br, bg, bb] = base.toArray().map((v) => Math.round(v * 255));
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng() - 0.5) * 36;
    img.data[i] = Math.min(255, Math.max(0, br + n));
    img.data[i + 1] = Math.min(255, Math.max(0, bg + n * 0.85));
    img.data[i + 2] = Math.min(255, Math.max(0, bb + n * 0.7));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return finishAlbedo(canvas, 6);
}

export function makeBarkAlbedoTexture(rng: () => number, size = 128): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#5a3d2e";
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 6) {
    const shade = 22 + Math.floor(rng() * 18);
    ctx.strokeStyle = `rgb(${shade},${Math.round(shade * 0.65)},${Math.round(shade * 0.45)})`;
    ctx.lineWidth = 1 + rng();
    ctx.beginPath();
    ctx.moveTo(x + rng() * 2, 0);
    ctx.lineTo(x + rng() * 3, size);
    ctx.stroke();
  }
  return finishAlbedo(canvas, 2);
}

/** Equirect sky: zenith blue, warm horizon, no flat screen wash. */
export function makeSkyGradientTexture(size = 512): CanvasTexture {
  const pack = canvas2d(size * 2, size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, "#6aa8dc");
  g.addColorStop(0.38, "#b7d4ee");
  g.addColorStop(0.52, "#e8eef4");
  g.addColorStop(0.58, "#cfd8c4");
  g.addColorStop(1, "#9aaa88");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size * 2, size);
  const tex = finishAlbedo(canvas, 1);
  tex.mapping = EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

export function tileTexture(tex: CanvasTexture, tilesX: number, tilesY: number) {
  tex.repeat.set(tilesX, tilesY);
  tex.needsUpdate = true;
}
