import { useEffect, useRef, useState, type PointerEvent } from "react";
import { PerspectiveCamera, WebGLRenderer } from "@/lib/three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { GrowthView } from "@/lib/growth";
import { readPalette } from "@/lib/plan-draw";
import type { Lot } from "@/lib/types";
import {
  configureRenderer,
  createYardPreview3D,
  southEdgeCameraPosition,
  yardViewClip,
  YARD_PREVIEW_SKY,
} from "@/lib/yard-preview-3d";

export type YardPreview3DProps = {
  lot: Lot;
  width: number;
  height: number;
  selectedPlantId: string | null;
  live: { id: string; x: number; y: number } | null;
  cameraOverlay: boolean;
  growthView: GrowthView;
  onPointerDownPlant: (id: string) => void;
  onDragPlant: (id: string, x: number, y: number) => void;
  onDragEnd: () => void;
};

type Runtime = {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  preview: ReturnType<typeof createYardPreview3D>;
  controls: OrbitControls;
  invalidate: (burst?: number) => void;
};

type CameraPose = {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
};

function lotFitKey(lot: Lot) {
  return `${lot.widthFt}x${lot.depthFt}`;
}

type OrbitInternals = OrbitControls & {
  _sphericalDelta: { set: (radius: number, phi: number, theta: number) => void };
  _panOffset: { set: (x: number, y: number, z: number) => void };
  _scale: number;
};

function configureOrbit(controls: OrbitControls, camera: PerspectiveCamera, lot: Lot) {
  const clip = yardViewClip(lot);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.screenSpacePanning = true;
  controls.rotateSpeed = 1;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.minDistance = clip.minDistance;
  controls.maxDistance = clip.maxDistance;
  camera.near = clip.near;
  camera.far = clip.far;
  camera.updateProjectionMatrix();
}

/** Drop leftover rotate/pan/zoom inertia so a flick cannot keep moving the camera. */
function haltOrbit(controls: OrbitControls) {
  const orbit = controls as OrbitInternals;
  orbit.enabled = false;
  orbit._sphericalDelta.set(0, 0, 0);
  orbit._panOffset.set(0, 0, 0);
  orbit._scale = 1;
}

function frameSouthEdge(
  camera: PerspectiveCamera,
  controls: OrbitControls,
  lot: Lot,
  live: { id: string; x: number; y: number } | null,
  aspect: number,
) {
  const framed = southEdgeCameraPosition(lot, live, aspect);
  camera.position.copy(framed.position);
  camera.fov = framed.fov;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.lookAt(framed.target);
  controls.target.copy(framed.target);
  controls.update();
}

export function YardPreview3D({
  lot,
  width,
  height,
  selectedPlantId,
  live,
  cameraOverlay,
  growthView,
  onPointerDownPlant,
  onDragPlant,
  onDragEnd,
}: YardPreview3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<Runtime | null>(null);
  const dragRef = useRef<{ id: string; moved: boolean; clientX: number; clientY: number } | null>(null);
  const fittedLotKeyRef = useRef<string | null>(null);
  const overlayPoseRef = useRef<CameraPose | null>(null);
  const overlayViewKeyRef = useRef<string | null>(null);
  const viewSizeRef = useRef({ w: 0, h: 0 });
  const cameraOverlayRef = useRef(cameraOverlay);
  cameraOverlayRef.current = cameraOverlay;
  const [runtimeReady, setRuntimeReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const host = canvas;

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

    const renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    configureRenderer(renderer);

    const clip = yardViewClip(lot);
    const camera = new PerspectiveCamera(52, 1, clip.near, clip.far);
    const preview = createYardPreview3D(palette);
    preview.bindRenderer(renderer);
    const controls = new OrbitControls(camera, canvas);
    configureOrbit(controls, camera, lot);
    const initCam = southEdgeCameraPosition(lot, null, 4 / 3);
    camera.position.copy(initCam.position);
    camera.fov = initCam.fov;
    camera.lookAt(initCam.target);
    controls.target.copy(initCam.target);
    controls.update();

    // Render on demand: idle scenes cost no GPU frames, while orbit damping and
    // fresh scene/texture changes request the frames they need.
    let frame = 0;
    let settleFrames = 0;
    const tick = () => {
      frame = 0;
      let changed = false;
      if (controls.enabled) changed = controls.update() === true;
      preview.updateBillboards(camera);
      renderer.render(preview.scene, camera);
      if (settleFrames > 0) {
        settleFrames -= 1;
        changed = true;
      }
      if (changed) frame = requestAnimationFrame(tick);
    };
    const invalidate = (burst = 0) => {
      if (burst > settleFrames) settleFrames = burst;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onControlsChange = () => invalidate();
    controls.addEventListener("change", onControlsChange);
    invalidate(8);

    function onPointerDownCapture(event: globalThis.PointerEvent) {
      const state = runtimeRef.current;
      if (!state) return;
      if (cameraOverlayRef.current) {
        haltOrbit(state.controls);
        return;
      }
      const rect = host.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      const id = state.preview.pickPlant(ndcX, ndcY, state.camera);
      // Native capture runs before OrbitControls' target listener.
      if (id) haltOrbit(state.controls);
      else state.controls.enabled = true;
    }
    host.addEventListener("pointerdown", onPointerDownCapture, true);

    runtimeRef.current = { renderer, camera, preview, controls, invalidate };
    setRuntimeReady(true);

    return () => {
      host.removeEventListener("pointerdown", onPointerDownCapture, true);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      controls.removeEventListener("change", onControlsChange);
      controls.dispose();
      preview.dispose();
      renderer.dispose();
      runtimeRef.current = null;
      fittedLotKeyRef.current = null;
      overlayPoseRef.current = null;
      overlayViewKeyRef.current = null;
      viewSizeRef.current = { w: 0, h: 0 };
      setRuntimeReady(false);
    };
    // First mount only. Real aspect and lot-size refits happen in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const state = runtimeRef.current;
    if (!state || !runtimeReady || width < 2 || height < 2) return;

    const aspect = width / height;
    const { renderer, camera, preview, controls, invalidate } = state;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (viewSizeRef.current.w !== width || viewSizeRef.current.h !== height) {
      renderer.setSize(width, height, false);
      viewSizeRef.current = { w: width, h: height };
    }
    renderer.setClearColor(YARD_PREVIEW_SKY, cameraOverlay ? 0 : 1);
    preview.rebuild(lot, selectedPlantId, live, cameraOverlay, growthView);
    configureOrbit(controls, camera, lot);

    const key = lotFitKey(lot);

    if (cameraOverlay) {
      if (!overlayPoseRef.current) {
        overlayPoseRef.current = {
          position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
          fov: camera.fov,
        };
      }
      haltOrbit(controls);
      const overlayViewKey = `${key}@${aspect}`;
      if (overlayViewKeyRef.current !== overlayViewKey) {
        frameSouthEdge(camera, controls, lot, live, aspect);
        overlayViewKeyRef.current = overlayViewKey;
      }
      invalidate(8);
      return;
    }

    overlayViewKeyRef.current = null;

    if (overlayPoseRef.current) {
      const pose = overlayPoseRef.current;
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      camera.fov = pose.fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      controls.target.set(pose.target.x, pose.target.y, pose.target.z);
      overlayPoseRef.current = null;
      fittedLotKeyRef.current = key;
      controls.update();
    } else if (fittedLotKeyRef.current !== key) {
      frameSouthEdge(camera, controls, lot, live, aspect);
      fittedLotKeyRef.current = key;
    }

    if (dragRef.current) haltOrbit(controls);
    else controls.enabled = true;
    // Covers the rebuild plus billboard textures that finish loading shortly after.
    invalidate(30);
  }, [lot, selectedPlantId, live, cameraOverlay, growthView, width, height, runtimeReady]);

  function ndcFromEvent(event: { clientX: number; clientY: number }) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    return { x, y };
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const state = runtimeRef.current;
    const ndc = ndcFromEvent(event);
    if (!state || !ndc) return;
    const id = state.preview.pickPlant(ndc.x, ndc.y, state.camera);
    if (!id) {
      dragRef.current = null;
      if (!cameraOverlayRef.current) state.controls.enabled = true;
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id, moved: false, clientX: event.clientX, clientY: event.clientY };
    haltOrbit(state.controls);
    onPointerDownPlant(id);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    const state = runtimeRef.current;
    const ndc = ndcFromEvent(event);
    if (!drag || !state || !ndc) return;
    if (
      !drag.moved &&
      Math.abs(event.clientX - drag.clientX) <= 10 &&
      Math.abs(event.clientY - drag.clientY) <= 10
    ) {
      return;
    }
    const world = state.preview.worldFromScreen(ndc.x, ndc.y, state.camera);
    if (!world) return;
    drag.moved = true;
    onDragPlant(drag.id, world.x, world.y);
  }

  function onPointerUp() {
    dragRef.current = null;
    const state = runtimeRef.current;
    if (state && !cameraOverlayRef.current) state.controls.enabled = true;
    onDragEnd();
  }

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full touch-none"
      aria-label="3D yard preview. Drag empty ground to look around, scroll or pinch to zoom, drag a plant to move it."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
