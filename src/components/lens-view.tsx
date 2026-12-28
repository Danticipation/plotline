import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { clamp, snapHalf } from "@/lib/format";
import {
  GROWTH_ESTIMATE_NOTE,
  GROWTH_YEARS,
  isGrowthEstimate,
  type GrowthView,
} from "@/lib/growth";
import { southEdgeName } from "@/lib/orientation";
import { usePlot } from "@/lib/store";
const YardPreview3D = lazy(() =>
  import("@/components/yard-preview-3d").then((mod) => ({ default: mod.YardPreview3D })),
);

export function LensView({ onClose, onLongPressPlant }: { onClose: () => void; onLongPressPlant?: (id: string) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lot = usePlot((state) => state.lot);
  const selected = usePlot((state) => state.selected);
  const [camera, setCamera] = useState<"off" | "on" | "denied">("off");
  const [growthView, setGrowthView] = useState<GrowthView>("mature");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<{ id: string; x: number; y: number } | null>(null);
  const liveCommitRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const dragMovedRef = useRef(false);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ignorePlantDragRef = useRef(false);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function toggleCamera() {
    if (camera === "on") {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCamera("off");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamera("on");
    } catch {
      setCamera("denied");
    }
  }

  function clearPlantLongPress() {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = null;
  }

  function onPointerDownPlant(id: string) {
    ignorePlantDragRef.current = false;
    dragMovedRef.current = false;
    usePlot.getState().select({ kind: "plant", id });
    clearPlantLongPress();
    longPressRef.current = setTimeout(() => {
      longPressRef.current = null;
      ignorePlantDragRef.current = true;
      liveCommitRef.current = null;
      setLive(null);
      dragMovedRef.current = false;
      onLongPressPlant?.(id);
    }, 500);
  }

  function onDragPlant(id: string, x: number, y: number) {
    if (ignorePlantDragRef.current) return;
    clearPlantLongPress();
    dragMovedRef.current = true;
    const snappedX = snapHalf(clamp(x, 0.5, lot.widthFt - 0.5));
    const snappedY = snapHalf(clamp(y, 0.5, lot.depthFt - 0.5));
    const next = { id, x: snappedX, y: snappedY };
    liveCommitRef.current = next;
    setLive(next);
  }

  function onDragEnd() {
    clearPlantLongPress();
    const commit = liveCommitRef.current;
    if (!ignorePlantDragRef.current && dragMovedRef.current && commit) {
      usePlot.getState().movePlant(commit.id, commit.x, commit.y);
    }
    ignorePlantDragRef.current = false;
    liveCommitRef.current = null;
    setLive(null);
    dragMovedRef.current = false;
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl leading-none tracking-tight">From the {southEdgeName(lot)} edge</p>
          <p className="text-xs text-muted">Drag empty ground to look around. Scroll or pinch to zoom. Drag a plant to move it. The figure is six feet tall.</p>
        </div>
        <button type="button" onClick={toggleCamera} className="h-11 shrink-0 rounded-md border border-line px-3 text-sm transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96]">
          {camera === "on" ? "Close camera" : "Camera"}
        </button>
        <button type="button" aria-label="Close view" onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-md border border-line transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96]">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-3 py-2">
        <div
          role="group"
          aria-label="Plant size over time"
          className="inline-flex shrink-0 overflow-hidden rounded-md border border-line"
        >
          {(["mature", ...GROWTH_YEARS] as const).map((option) => {
            const active = growthView === option;
            const label = option === "mature" ? "Mature" : `Year ${option}`;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={() => setGrowthView(option)}
                className={`h-11 min-w-11 border-l border-line px-2.5 text-sm transition-[background-color,color,transform] duration-150 ease-out first:border-l-0 active:scale-[0.96] ${active ? "bg-ink text-paper" : "text-ink hover:bg-paper-deep"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="min-w-0 flex-1 basis-56 text-xs leading-snug text-muted">
          {isGrowthEstimate(growthView)
            ? GROWTH_ESTIMATE_NOTE
            : "Mature size from the catalog. Pick a year to estimate how the planting may fill in."}
        </p>
      </div>
      {camera === "denied" && (
        <p className="px-3 py-2 text-sm text-clay">The camera stayed off. This view still shows the lot, with a person for scale. Nothing is uploaded either way.</p>
      )}
      <div ref={wrapRef} className="relative min-h-0 flex-1">
        <video ref={videoRef} playsInline muted className={camera === "on" ? "absolute inset-0 h-full w-full object-cover" : "hidden"} />
        {size.w >= 2 && size.h >= 2 && (
          <Suspense fallback={<p className="absolute inset-0 flex items-center justify-center text-sm text-muted">Loading preview…</p>}>
            <YardPreview3D
              lot={lot}
              width={size.w}
              height={size.h}
              selectedPlantId={selected?.kind === "plant" ? selected.id : null}
              live={live}
              cameraOverlay={camera === "on"}
              growthView={growthView}
              onPointerDownPlant={onPointerDownPlant}
              onDragPlant={onDragPlant}
              onDragEnd={onDragEnd}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}