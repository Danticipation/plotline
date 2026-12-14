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

export function makeGravelTexture(size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#a99a83";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.5 + Math.random() * 3.5;
    const shade = 120 + Math.floor(Math.random() * 90);
    const warm = Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade + warm},${shade + Math.floor(warm * 0.6)},${shade - Math.floor(warm * 0.5)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.6 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.45, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishAlbedo(canvas, 5);
}

export function makeGravelBumpTexture(size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#6f6f6f";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.5 + Math.random() * 3.5;
    const g = 140 + Math.floor(Math.random() * 100);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.6 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishBump(canvas, 5);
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

export function makeStuccoTexture(base: string, shadow: string, size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const [br, bg, bb] = hexToColor(base).toArray().map((v) => Math.round(v * 255));
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    img.data[i] = Math.max(0, Math.min(255, br + n));
    img.data[i + 1] = Math.max(0, Math.min(255, bg + n * 0.92));
    img.data[i + 2] = Math.max(0, Math.min(255, bb + n * 0.8));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = shadow;
  for (let i = 0; i < 240; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 0.5 + Math.random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 90; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 0.6 + Math.random() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishAlbedo(canvas, 2);
}

export function makeBrickTexture(base: string, mortar: string, size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);
  const [br, bg, bb] = hexToColor(base).toArray().map((v) => Math.round(v * 255));
  const brickW = 32;
  const brickH = 14;
  const gap = 3;
  for (let y = 0, row = 0; y < size + brickH; y += brickH, row++) {
    const shift = (row % 2) * (brickW / 2);
    for (let x = -brickW; x < size + brickW; x += brickW) {
      const n = Math.floor((Math.random() - 0.5) * 20);
      ctx.fillStyle = `rgb(${br + n},${bg + n},${bb + n})`;
      ctx.fillRect(x + shift + gap, y + gap, brickW - gap * 2, brickH - gap * 2);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(x + shift + gap, y + gap, brickW - gap * 2, 2);
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      ctx.fillRect(x + shift + gap, y + brickH - gap - 2, brickW - gap * 2, 2);
    }
  }
  return finishAlbedo(canvas, 2);
}

export function makeStandingSeamTexture(base: string, size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 24) {
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = "rgba(20,28,34,0.3)";
    ctx.fillRect(x + 4, 0, 2, size);
    ctx.fillStyle = "rgba(0,0,0,0.06)";
    ctx.fillRect(x + 8, 0, 14, size);
  }
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = "#ffffff";
  for (let y = 0; y < size; y += 48) ctx.fillRect(0, y, size, 2);
  return finishAlbedo(canvas, 2);
}

export function makeRoofShingleBumpTexture(size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#9a9a9a";
  ctx.fillRect(0, 0, size, size);
  const rowH = 14;
  const tabW = 22;
  for (let y = 0, row = 0; y < size; y += rowH, row++) {
    const shift = (row % 2) * (tabW / 2);
    for (let x = -tabW; x < size; x += tabW) {
      ctx.fillStyle = "#c6c6c6";
      ctx.fillRect(x + shift + 1, y + 1, tabW - 2, rowH - 3);
      ctx.fillStyle = "#545454";
      ctx.fillRect(x + shift + 1, y + rowH - 3, tabW - 2, 2);
    }
  }
  return finishBump(canvas, 4);
}

export function makeVerticalBoardTexture(base: string, shadow: string, size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const board = 20;
  for (let x = 0; x < size; x += board) {
    const n = Math.floor((Math.random() - 0.5) * 16);
    ctx.fillStyle = `rgb(${Math.round(235 + n)},${Math.round(229 + n)},${Math.round(215 + n)})`;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(x + 2, 0, board - 4, size);
    ctx.globalAlpha = 1;
    ctx.fillStyle = shadow;
    ctx.fillRect(x + board - 2, 0, 2, size);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(x, 0, 2, size);
  }
  return finishAlbedo(canvas, 2);
}

export function makeVerticalBoardBumpTexture(size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#b4b4b4";
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 20) {
    ctx.fillStyle = "#e2e2e2";
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = "#505050";
    ctx.fillRect(x + 18, 0, 2, size);
  }
  return finishBump(canvas, 2);
}

export function makeDoorTexture(base: string, size = 128): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const [br, bg, bb] = hexToColor(base).toArray().map((v) => Math.round(v * 255));
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 7) {
    ctx.strokeStyle = `rgba(${Math.round(br * 0.6)},${Math.round(bg * 0.6)},${Math.round(bb * 0.6)},0.55)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + (Math.random() - 0.5) * 2, 0);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, size);
    ctx.stroke();
  }
  for (const y of [14, 68]) {
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(9, y, size - 18, 40);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fillRect(9, y, size - 18, 2);
  }
  return finishAlbedo(canvas, 1);
}

export function makeFoliageNormalTexture(base: Color, rng: () => number, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const [br, bg, bb] = base.toArray().map((v) => Math.round(v * 255));

  // Build height map using same leaf-ellipse shapes as the albedo
  const height = new Float32Array(size * size);
  // Base noise
  for (let i = 0; i < size * size; i++) {
    height[i] = (rng() - 0.5) * 0.18;
  }
  // Leaf ellipses as height bumps
  for (let i = 0; i < 420; i++) {
    const t = rng();
    const cx = rng() * size;
    const cy = rng() * size;
    const rx = 3 + rng() * 7;
    const ry = 1.6 + rng() * 4;
    const angle = rng() * Math.PI;
    const h = 0.35 + rng() * 0.45;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const x0 = Math.max(0, Math.floor(cx - rx - 2));
    const x1 = Math.min(size - 1, Math.ceil(cx + rx + 2));
    const y0 = Math.max(0, Math.floor(cy - ry - 2));
    const y1 = Math.min(size - 1, Math.ceil(cy + ry + 2));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        const dy = py - cy;
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const d = (lx / rx) ** 2 + (ly / ry) ** 2;
        if (d < 1) {
          const falloff = (1 - d) * (1 - d);
          height[py * size + px] += falloff * h * (0.72 + t * 0.28);
        }
      }
    }
    void [br, bg, bb]; // used only for albedo colour reference; suppresses unused-var lint
  }

  // Sobel kernel height-to-normal derivation
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (py: number, px: number) => {
        const cy2 = Math.min(size - 1, Math.max(0, py));
        const cx2 = Math.min(size - 1, Math.max(0, px));
        return height[cy2 * size + cx2];
      };
      const tl = idx(y - 1, x - 1); const tc = idx(y - 1, x); const tr = idx(y - 1, x + 1);
      const ml = idx(y,     x - 1);                             const mr = idx(y,     x + 1);
      const bl = idx(y + 1, x - 1); const bc = idx(y + 1, x); const br2 = idx(y + 1, x + 1);
      const nx = (tl + 2 * ml + bl) - (tr + 2 * mr + br2);
      const ny = (tl + 2 * tc + tr) - (bl + 2 * bc + br2);
      const nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      const base2 = (y * size + x) * 4;
      img.data[base2]     = Math.round((nx / len * 0.5 + 0.5) * 255);
      img.data[base2 + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
      img.data[base2 + 2] = Math.round((nz / len * 0.5 + 0.5) * 255);
      img.data[base2 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishBump(canvas, 6);
}

export function makeBarkNormalTexture(rng: () => number, size = 128): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;

  // Build height map: vertical grain lines = bright ridges, horizontal = dark grooves
  const height = new Float32Array(size * size);
  // Base noise
  for (let i = 0; i < size * size; i++) {
    height[i] = (rng() - 0.5) * 0.1;
  }
  // Vertical grain ridges (same rhythm as bark albedo: every ~5px with jitter)
  for (let x = 0; x < size; x += 5) {
    const ridge = 0.5 + rng() * 0.5;
    const width = 1 + rng() * 1.6;
    for (let y = 0; y < size; y++) {
      for (let dx = -2; dx <= 2; dx++) {
        const px = x + dx;
        if (px < 0 || px >= size) continue;
        const falloff = Math.max(0, 1 - Math.abs(dx) / width);
        height[y * size + px] += falloff * ridge * 0.6;
      }
    }
  }
  // Horizontal grooves (same 8 lines as bark albedo)
  for (let i = 0; i < 8; i++) {
    const y = Math.floor(rng() * size);
    const depth = -0.4 - rng() * 0.3;
    for (let x = 0; x < size; x++) {
      for (let dy = -1; dy <= 1; dy++) {
        const py = y + dy;
        if (py < 0 || py >= size) continue;
        const falloff = 1 - Math.abs(dy);
        height[py * size + x] += falloff * depth;
      }
    }
  }

  // Sobel kernel to normals
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (py: number, px: number) => {
        const cy2 = Math.min(size - 1, Math.max(0, py));
        const cx2 = Math.min(size - 1, Math.max(0, px));
        return height[cy2 * size + cx2];
      };
      const tl = idx(y - 1, x - 1); const tc = idx(y - 1, x); const tr = idx(y - 1, x + 1);
      const ml = idx(y,     x - 1);                             const mr = idx(y,     x + 1);
      const bl = idx(y + 1, x - 1); const bc = idx(y + 1, x); const br2 = idx(y + 1, x + 1);
      const nx = (tl + 2 * ml + bl) - (tr + 2 * mr + br2);
      const ny = (tl + 2 * tc + tr) - (bl + 2 * bc + br2);
      const nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      const base2 = (y * size + x) * 4;
      img.data[base2]     = Math.round((nx / len * 0.5 + 0.5) * 255);
      img.data[base2 + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
      img.data[base2 + 2] = Math.round((nz / len * 0.5 + 0.5) * 255);
      img.data[base2 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishBump(canvas, 2);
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
    const n = (rng() - 0.5) * 28;
    img.data[i] = Math.min(255, Math.max(0, br + n));
    img.data[i + 1] = Math.min(255, Math.max(0, bg + n * 0.85));
    img.data[i + 2] = Math.min(255, Math.max(0, bb + n * 0.7));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 420; i++) {
    const t = rng();
    const r = Math.round(br * (0.72 + t * 0.45));
    const g = Math.round(bg * (0.78 + t * 0.4));
    const b = Math.round(bb * (0.7 + t * 0.35));
    // Blend opacity baked into RGB so canvas stays fully opaque (Three.js premultiplies alpha on upload)
    const alpha = 0.35 + rng() * 0.45;
    const rb = Math.round(r * alpha + br * (1 - alpha));
    const gb2 = Math.round(g * alpha + bg * (1 - alpha));
    const bb2 = Math.round(b * alpha + bb * (1 - alpha));
    ctx.fillStyle = `rgb(${rb},${gb2},${bb2})`;
    ctx.beginPath();
    ctx.ellipse(rng() * size, rng() * size, 3 + rng() * 7, 1.6 + rng() * 4, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bake globalAlpha=0.18 highlight blobs into RGB to keep canvas fully opaque
  ctx.fillStyle = `rgb(${Math.round(Math.min(255, br + 40) * 0.18 + br * 0.82)},${Math.round(Math.min(255, bg + 48) * 0.18 + bg * 0.82)},${Math.round(Math.min(255, bb + 18) * 0.18 + bb * 0.82)})`;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 6 + rng() * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishAlbedo(canvas, 6);
}

export function makeBarkAlbedoTexture(rng: () => number, size = 128): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = "#5a3d2e";
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (rng() > 0.86) {
        const n = 70 + Math.floor(rng() * 50);
        ctx.fillStyle = `rgb(${n},${Math.round(n * 0.62)},${Math.round(n * 0.42)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  for (let x = 0; x < size; x += 5) {
    const shade = 28 + Math.floor(rng() * 26);
    ctx.strokeStyle = `rgb(${shade},${Math.round(shade * 0.62)},${Math.round(shade * 0.42)})`;
    ctx.lineWidth = 1 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x + rng() * 2, 0);
    ctx.lineTo(x + rng() * 4, size);
    ctx.stroke();
  }
  // Bake globalAlpha=0.35 groove strokes into RGB — avoids premultiplied-alpha black on Three.js upload
  ctx.strokeStyle = `rgb(${Math.round(0x3a * 0.35 + 0x5a * 0.65)},${Math.round(0x28 * 0.35 + 0x3d * 0.65)},${Math.round(0x1c * 0.35 + 0x2e * 0.65)})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rng() - 0.5) * 8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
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
