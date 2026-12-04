import { useEffect, useRef, useState } from "react";
import { drawPlan } from "@/lib/plan-draw";
import type { Lot, Unit } from "@/lib/types";

export function SharePlan({ lot, unit }: { lot: Lot; unit: Unit }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      setSize({ w: rect.width, h: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w < 2 || size.h < 2) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    drawPlan(ctx, {
      lot,
      unit,
      cssW: size.w,
      cssH: size.h,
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
  }, [lot, unit, size]);

  return (
    <div ref={wrapRef} className="min-h-[min(70dvh,520px)] flex-1 border border-line bg-paper-deep">
      <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-label="Shared lot plan" />
    </div>
  );
}