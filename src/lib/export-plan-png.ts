import { drawPlan } from "@/lib/plan-draw";
import type { Lot, Unit } from "@/lib/types";

export function renderPlanToDataUrl(lot: Lot, unit: Unit, cssW = 1200): string {
  const aspect = Math.max(lot.widthFt, 1) / Math.max(lot.depthFt, 1);
  const cssH = Math.round(cssW / aspect) + 72;
  const canvas = document.createElement("canvas");
  const dpr = 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create canvas");
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  drawPlan(ctx, {
    lot,
    unit,
    cssW,
    cssH,
    dpr,
    zoom: 1,
    panX: 0,
    panY: 0,
    selected: null,
    livePlant: null,
    liveSpot: null,
    preview: null,
    draft: null,
  });
  return canvas.toDataURL("image/png");
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.click();
}