import { useEffect, useRef, useState, type PointerEvent } from "react";
import { readPalette } from "@/lib/plan-draw";
import type { Lot } from "@/lib/types";
import { southEdgeCameraPosition, YARD_PREVIEW_SKY } from "@/lib/yard-preview-3d";

export type YardPreview3DProps = {
  lot: Lot;
  width: number;
  height: number;
  selectedPlantId: string | null;
  live: { id: string; x: number; y: number } | null;
  cameraOverlay: boolean;
  onPointerDownPlant: (id: string) => void;
  onDragPlant: (id: string, x: number, y: number) => void;
  onDragEnd: () => void;
};

type Runtime = {
  renderer: import("three").WebGLRenderer;
  camera: import("three").PerspectiveCamera;
  preview: ReturnType<typeof import("@/lib/yard-preview-3d").createYardPreview3D>;
};

export function YardPreview3D({
  lot,
  width,
  height,
  selectedPlantId,
  live,
  cameraOverlay,
  onPointerDownPlant,
  onDragPlant,
  onDragEnd,
}: YardPreview3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<Runtime | null>(null);
  const dragRef = useRef<{ id: string; moved: boolean } | null>(null);
  const [runtimeReady, setRuntimeReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;

    void (async () => {
      const THREE = await import("three");
      const { createYardPreview3D, configureRenderer } = await import("@/lib/yard-preview-3d");
      if (cancelled) return;

      const theme = readPalette();
      const palette = {
        paper: theme.paper,
        paperDeep: theme.paperDeep,
        ink: theme.ink,
        moss: theme.moss,
        mossDeep: theme.mossDeep,
        clay: theme.clay,
        muted: theme.muted,
      };

      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      configureRenderer(renderer);

      const camera = new THREE.PerspectiveCamera(52, 1, 0.08, 500);
      const preview = createYardPreview3D(palette);
      if (cancelled) {
        preview.dispose();
        renderer.dispose();
        return;
      }

      runtimeRef.current = { renderer, camera, preview };

      const initCam = southEdgeCameraPosition(lot, null, 4 / 3);
      camera.position.copy(initCam.position);
      camera.fov = initCam.fov;
      camera.lookAt(initCam.target);
      setRuntimeReady(true);
    })();

    return () => {
      cancelled = true;
      const state = runtimeRef.current;
      if (state) {
        state.preview.dispose();
        state.renderer.dispose();
        runtimeRef.current = null;
      }
      setRuntimeReady(false);
    };
  }, []);

  useEffect(() => {
    const state = runtimeRef.current;
    if (!state || !runtimeReady || width < 2 || height < 2) return;

    const aspect = width / height;
    const cam = southEdgeCameraPosition(lot, live, aspect);
    state.camera.position.copy(cam.position);
    state.camera.lookAt(cam.target);
    state.camera.fov = cam.fov;
    state.camera.aspect = aspect;
    state.camera.updateProjectionMatrix();
    state.renderer.setSize(width, height, false);
    state.renderer.setClearColor(YARD_PREVIEW_SKY, cameraOverlay ? 0 : 1);
    state.preview.rebuild(lot, selectedPlantId, live, cameraOverlay);
    state.renderer.render(state.preview.scene, state.camera);

  }, [lot, selectedPlantId, live, cameraOverlay, width, height, runtimeReady]);

  function ndcFromEvent(event: { clientX: number; clientY: number }) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    return { x, y };
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const state = runtimeRef.current;
    const ndc = ndcFromEvent(event);
    if (!state || !ndc) return;
    const id = state.preview.pickPlant(ndc.x, ndc.y, state.camera);
    if (!id) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id, moved: false };
    onPointerDownPlant(id);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    const state = runtimeRef.current;
    const ndc = ndcFromEvent(event);
    if (!drag || !state || !ndc) return;
    const world = state.preview.worldFromScreen(ndc.x, ndc.y, state.camera);
    if (!world) return;
    drag.moved = true;
    onDragPlant(drag.id, world.x, world.y);
  }

  function onPointerUp() {
    dragRef.current = null;
    onDragEnd();
  }

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}