import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Camera, Redo2, Ruler, Sparkles, Undo2 } from "lucide-react";
import { LotSyncProvider, useLotSyncApi } from "@/hooks/lot-sync-context";
import { SignedIn, SignedOut, UserButton } from "@/lib/auth/gates";
import { effectiveZone } from "@/lib/advice";
import { getPlace } from "@/lib/climate";
import { getPlant } from "@/lib/plants";
import { plantArchetype } from "@/lib/plant-archetypes";
import { placeInBestSpot } from "@/lib/place";
import { snapHalf } from "@/lib/format";
import { usePlot } from "@/lib/store";
import type { Tool } from "@/lib/types";
import { AskPanel } from "@/components/ask-panel";
import { BudgetAskPanel } from "@/components/budget-ask-panel";
import { BudgetBar } from "@/components/budget-bar";
import { InspectorBody, VerdictBar } from "@/components/inspector";
import { LensView } from "@/components/lens-view";
import { LotDialog } from "@/components/lot-dialog";
import { PlanCanvas, type PlanHandle } from "@/components/plan-canvas";
import { PlantMark } from "@/components/plant-mark";
import { PlantRail } from "@/components/plant-rail";
import { SetupScreen } from "@/components/setup-screen";
import {
  Car,
  Droplets,
  Grip,
  Flower2,
  Grid3x3,
  Home,
  Minus,
  MousePointer2,
  Square,
  Warehouse,
  Box,
} from "lucide-react";

const TOOLS: { id: Tool; label: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Move", icon: MousePointer2 },
  { id: "bed", label: "Bed", icon: Flower2 },
  { id: "lawn", label: "Lawn", icon: Grid3x3 },
  { id: "patio", label: "Patio", icon: Square },
  { id: "path", label: "Path", icon: Minus },
  { id: "driveway", label: "Driveway", icon: Car },
  { id: "gravel", label: "Gravel", icon: Grip },
  { id: "water", label: "Water", icon: Droplets },
  { id: "house", label: "House", icon: Home },
  { id: "shop", label: "Shop", icon: Warehouse },
  { id: "shed", label: "Shed", icon: Box },
];

export function StudioGate() {
  const [hydrated, setHydrated] = useState(() => (typeof window === "undefined" ? false : usePlot.persist.hasHydrated()));
  useEffect(() => {
    if (usePlot.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }
    const unsub = usePlot.persist.onFinishHydration(() => setHydrated(true));
    void usePlot.persist.rehydrate();
    return unsub;
  }, []);
  if (!hydrated) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center bg-paper text-ink">
        <p className="font-display text-2xl">Plotline</p>
        <p className="pt-2 text-sm text-muted">Loading the lot…</p>
      </main>
    );
  }
  return (
    <LotSyncProvider>
      <Studio />
    </LotSyncProvider>
  );
}

function Studio() {
  const configured = usePlot((state) => state.configured);
  if (!configured) return <SetupScreen />;
  return <Planner />;
}

function Planner() {
  const lotSync = useLotSyncApi();
  const lot = usePlot((state) => state.lot);
  const canUndo = usePlot((state) => state.past.length > 0);
  const canRedo = usePlot((state) => state.future.length > 0);
  const planRef = useRef<PlanHandle>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [lifting, setLifting] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  const [budgetAsk, setBudgetAsk] = useState(false);
  const [lens, setLens] = useState(false);
  const [lotOpen, setLotOpen] = useState(false);
  const [ghost, setGhost] = useState<{ plantId: string; px: number; py: number } | null>(null);
  const [preview, setPreview] = useState<{ plantId: string; x: number; y: number } | null>(null);
  const place = getPlace(lot.placeId);
  const zone = effectiveZone(lot);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      const state = usePlot.getState();
      if (!state.selected) return;
      event.preventDefault();
      if (state.selected.kind === "plant") state.removePlant(state.selected.id);
      else state.removeSpot(state.selected.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onPlantPointerDown(event: PointerEvent<HTMLButtonElement>, plantId: string) {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let active = false;
    let max = 0;
    function move(ev: globalThis.PointerEvent) {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      max = Math.max(max, Math.hypot(dx, dy));
      if (!active) {
        if (ev.pointerType === "touch") {
          const up = startY - ev.clientY;
          if (up < 18 || Math.abs(dx) > up) return;
        } else if (max < 6) return;
        active = true;
      }
      const world = planRef.current?.clientToWorld(ev.clientX, ev.clientY) ?? null;
      setGhost({ plantId, px: ev.clientX, py: ev.clientY });
      setPreview(world && world.x >= 0 && world.y >= 0 && world.x <= lot.widthFt && world.y <= lot.depthFt ? { plantId, x: snapHalf(world.x), y: snapHalf(world.y) } : null);
    }
    function up(ev: globalThis.PointerEvent) {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const world = planRef.current?.clientToWorld(ev.clientX, ev.clientY);
      setGhost(null);
      setPreview(null);
      if (!active) {
        if (max < 8) placeInBestSpot(plantId);
        return;
      }
      if (!world) return;
      const current = usePlot.getState().lot;
      if (world.x < 0 || world.y < 0 || world.x > current.widthFt || world.y > current.depthFt) return;
      usePlot.getState().addPlant(plantId, world.x, world.y);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const ghostPlant = ghost ? getPlant(ghost.plantId) : null;

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-paper text-ink">
      <header className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl leading-none tracking-tight">Plotline</p>
          <p className="truncate text-xs text-muted">
            Zone {zone} · {place?.name} · {lot.name}
          </p>
        </div>
        <button type="button" aria-label="Lot settings" onClick={() => setLotOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-3 text-sm transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96]">
          <Ruler className="size-4" />
          <span className="hidden sm:inline">Lot</span>
        </button>
        <button type="button" aria-label="Undo" disabled={!canUndo} onClick={() => usePlot.getState().undo()} className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-3 text-sm transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40">
          <Undo2 className="size-4" />
          <span className="hidden sm:inline">Undo</span>
        </button>
        <button type="button" aria-label="Redo" disabled={!canRedo} onClick={() => usePlot.getState().redo()} className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-3 text-sm transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40">
          <Redo2 className="size-4" />
          <span className="hidden sm:inline">Redo</span>
        </button>
        <button type="button" aria-label="Stand in the lot" onClick={() => setLens(true)} className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-3 text-sm transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96]">
          <Camera className="size-4" />
          <span className="hidden sm:inline">View</span>
        </button>
        <button type="button" aria-label="Ask Plotline" onClick={() => setAsk(true)} className="inline-flex h-11 items-center gap-2 rounded-md bg-moss px-3 text-sm text-paper transition-[background-color,transform] duration-150 ease-out hover:bg-moss-deep active:scale-[0.96]">
          <Sparkles className="size-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
        <SignedIn>
          <UserButton />
        </SignedIn>
        <SignedOut>
          <Link
            to="/login"
            className="inline-flex h-11 items-center rounded-md border border-line px-3 text-sm"
          >
            Sign in
          </Link>
        </SignedOut>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <PlantRail
          lifting={lifting}
          onPlantPointerDown={onPlantPointerDown}
          mobileOpen={railOpen}
          onClose={() => setRailOpen(false)}
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col max-md:order-1 md:order-2">
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-paper-deep/40 px-2 py-2">
            {TOOLS.map((item) => {
              const Icon = item.icon;
              const on = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTool(item.id)}
                  className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] ${on ? "bg-ink text-paper shadow-card" : "text-ink hover:bg-paper"}`}
                >
                  <Icon className="size-4" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setRailOpen(true)}
              className="ml-auto inline-flex h-11 shrink-0 items-center gap-1.5 rounded-md border border-line bg-paper px-3 text-sm md:hidden"
            >
              + Add plant
            </button>
          </div>
          {tool !== "select" && <p className="px-3 pb-1 text-xs text-muted">Drag a rectangle on the lot. North is up.</p>}
          <PlanCanvas
            ref={planRef}
            tool={tool}
            preview={preview}
            onLift={setLifting}
            onLongPress={() => setSheet(true)}
            onInspect={() => setSheet(true)}
          />
          <BudgetBar compact />
          <VerdictBar onOpen={() => setSheet(true)} />
        </div>
        <aside className="hidden min-h-0 w-80 shrink-0 overflow-y-auto border-l border-line xl:order-3 xl:flex xl:flex-col">
          <InspectorBody onAsk={() => setAsk(true)} onBudgetAsk={() => setBudgetAsk(true)} />
        </aside>
      </div>
      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end bg-ink/40 xl:hidden" role="dialog" aria-modal="true" aria-label="Plant notes">
          <button type="button" aria-label="Close notes" className="absolute inset-0" onClick={() => setSheet(false)} />
          <div className="relative max-h-5/6 w-full overflow-y-auto border-t border-line bg-paper">
            <div className="flex justify-end px-3 pt-3">
              <button type="button" onClick={() => setSheet(false)} className="h-11 rounded-md border border-line px-4 text-sm">
                Close
              </button>
            </div>
            <InspectorBody
              onAsk={() => {
                setSheet(false);
                setAsk(true);
              }}
              onBudgetAsk={() => {
                setSheet(false);
                setBudgetAsk(true);
              }}
            />
          </div>
        </div>
      )}
      {ask && (
        <AskPanel
          onClose={() => setAsk(false)}
          onDesign={() => {
            setAsk(false);
            setBudgetAsk(true);
          }}
        />
      )}
      {budgetAsk && <BudgetAskPanel onClose={() => setBudgetAsk(false)} />}
      {lens && <LensView onClose={() => setLens(false)} onLongPressPlant={() => setSheet(true)} />}
      {lotOpen && <LotDialog onClose={() => setLotOpen(false)} lotSync={lotSync} />}
      {lotSync?.importOffer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="import-title">
          <div className="w-full max-w-md space-y-4 border border-line bg-paper p-5 sm:rounded-lg">
            <h2 id="import-title" className="font-display text-2xl">Save this lot to your account?</h2>
            <p className="text-sm text-muted">You have a lot on this device that is not in the cloud yet.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                className="h-11 flex-1 rounded-md bg-moss text-sm text-paper"
                onClick={() => void lotSync.importLocalLot()}
              >
                Import lot
              </button>
              <button type="button" className="h-11 flex-1 rounded-md border border-line text-sm" onClick={lotSync.dismissImport}>
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
      {lotSync?.replaceOffer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="replace-title">
          <div className="w-full max-w-md space-y-4 border border-line bg-paper p-5 sm:rounded-lg">
            <h2 id="replace-title" className="font-display text-2xl">This device has a different lot</h2>
            <p className="text-sm text-muted">
              Your account already has "{lotSync.replaceOffer.name}". Keep the plan on this device, or open the saved one. Keeping this device replaces that saved lot. Not now leaves this plan here and does not upload it.
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" className="h-11 rounded-md bg-moss text-sm text-paper" onClick={() => void lotSync.keepDeviceLot()}>
                Keep this device
              </button>
              <button type="button" className="h-11 rounded-md border border-line text-sm" onClick={() => void lotSync.useAccountLot()}>
                Open saved lot
              </button>
              <button type="button" className="h-11 rounded-md border border-line text-sm" onClick={lotSync.dismissReplace}>
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
      {ghost && ghostPlant && (
        <div className="pointer-events-none fixed z-50 flex items-center gap-2 rounded-md border border-ink bg-paper px-2 py-1 text-sm" style={{ left: ghost.px + 14, top: ghost.py + 14 }}>
          <PlantMark kind={ghostPlant.kind} archetype={plantArchetype(ghostPlant)} className="size-7" />
          {ghostPlant.name}
        </div>
      )}
    </main>
  );
}
