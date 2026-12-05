import { CanvasTexture, Color, LinearSRGBColorSpace, RepeatWrapping, SRGBColorSpace } from "three";

export function hexToColor(hex: string): Color {
  return new Color(hex);
}

function canvas2d(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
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

/** Vertical blades + dirt flecks so lawns read as turf, not a green slab. */
export function makeGrassAlbedoTexture(base: string, deep: string, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const [br, bg, bb] = hexToColor(base).toArray().map((v) => Math.round(v * 255));
  const [dr, dg, db] = hexToColor(deep).toArray().map((v) => Math.round(v * 255));
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 8 + Math.random() * 22;
    const w = 0.7 + Math.random() * 1.4;
    const t = Math.random();
    ctx.strokeStyle = `rgba(${Math.round(br + (dr - br) * t)},${Math.round(bg + (dg - bg) * t)},${Math.round(bb + (db - bb) * t)},0.85)`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - h);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgb(${dr},${dg},${db})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 6 + Math.random() * 10, 4);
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

export function makePaverTexture(base: string, grout: string, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, size, size);
  const cell = 32;
  const gap = 3;
  for (let y = 0; y < size; y += cell) {
    const rowShift = ((y / cell) % 2) * (cell / 2);
    for (let x = -cell; x < size; x += cell) {
      ctx.fillStyle = base;
      ctx.fillRect(x + rowShift + gap, y + gap, cell - gap * 2, cell - gap * 2);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(x + rowShift + gap, y + gap, cell - gap * 2, 3);
    }
  }
  return finishAlbedo(canvas, 4);
}

export function makeAsphaltTexture(size = 192): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 48 + Math.random() * 22;
    img.data[i] = n;
    img.data[i + 1] = n + 1;
    img.data[i + 2] = n + 4;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = "rgba(220,220,220,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, 40);
  ctx.lineTo(size - 8, size * 0.7);
  ctx.stroke();
  return finishAlbedo(canvas, 5);
}

export function makeClapboardTexture(base: string, shadow: string, size = 256): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = shadow;
  for (let y = 10; y < size; y += 14) {
    ctx.fillRect(0, y, size, 2);
  }
  return finishAlbedo(canvas, 3);
}

export function makeSkyGradientTexture(size = 512): CanvasTexture {
  const pack = canvas2d(size);
  if (!pack) return new CanvasTexture(document.createElement("canvas"));
  const { canvas, ctx } = pack;
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, "#7eb6e4");
  g.addColorStop(0.42, "#b7d6ef");
  g.addColorStop(1, "#e8f3f8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finishAlbedo(canvas, 1);
}

export function tileTexture(tex: CanvasTexture, tilesX: number, tilesY: number) {
  tex.repeat.set(tilesX, tilesY);
  tex.needsUpdate = true;
}
