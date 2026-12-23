import { create } from "zustand";
import { persist } from "zustand/middleware";
import { snapHalf, uid } from "@/lib/format";
import { nextSpotName, sunForNewSpot, typicalSpots } from "@/lib/spots";
import type { LotPayload } from "@/lib/lot-schema";
import type { LotSummary } from "@/lib/lots.functions";
import { normalizeSpotKind, type Lot, type Selection, type Soil, type SpotKind, type Unit } from "@/lib/types";

export type ConfigureInput = {
  name: string;
  widthFt: number;
  depthFt: number;
  soil: Soil;
  placeId: string;
  unit: Unit;
  typical: boolean;
};

type HistoryEntry = {
  configured: boolean;
  unit: Unit;
  lot: Lot;
  selected: Selection;
};

type PlotState = {
  configured: boolean;
  unit: Unit;
  lot: Lot;
  selected: Selection;
  activeLotId: string | null;
  cloudSync: boolean;
  lotSummaries: LotSummary[];
  past: HistoryEntry[];
  future: HistoryEntry[];
  configure: (input: ConfigureInput) => void;
  setUnit: (unit: Unit) => void;
  select: (selected: Selection) => void;
  addPlant: (plantId: string, x: number, y: number) => string;
  movePlant: (id: string, x: number, y: number) => void;
  removePlant: (id: string) => void;
  duplicatePlant: (id: string) => void;
  addSpot: (input: { kind: SpotKind; x: number; y: number; w: number; h: number }) => string;
  updateSpot: (id: string, patch: Partial<Lot["spots"][number]>) => void;
  moveSpot: (id: string, x: number, y: number) => void;
  removeSpot: (id: string) => void;
  duplicateSpot: (id: string) => void;
  bringSpotToFront: (id: string) => void;
  setLotMeta: (
    patch: Partial<
      Pick<
        Lot,
        | "name"
        | "widthFt"
        | "depthFt"
        | "northDeg"
        | "soil"
        | "placeId"
        | "zoneOverride"
        | "budgetTotalUsd"
        | "budgetPlantsUsd"
        | "budgetHardscapeUsd"
        | "budgetIncludesInstall"
      >
    >,
  ) => void;
  addPlacements: (items: { plantId: string; x: number; y: number }[]) => void;
  clearPlants: () => void;
  reset: () => void;
  applyServerLot: (id: string, payload: LotPayload) => void;
  setLotSummaries: (items: LotSummary[]) => void;
  setActiveLotId: (id: string | null) => void;
  setCloudSync: (enabled: boolean) => void;
  undo: () => void;
  redo: () => void;
};

const emptyLot = (): Lot => ({
  name: "Back lot",
  widthFt: 60,
  depthFt: 80,
  northDeg: 0,
  soil: "loam",
  placeId: "corvallis",
  zoneOverride: null,
  spots: [],
  placed: [],
  budgetTotalUsd: null,
  budgetIncludesInstall: false,
});

export const usePlot = create<PlotState>()(
  persist(
    (set, _get, api) => ({
      configured: false,
      unit: "ft",
      lot: emptyLot(),
      selected: null,
      activeLotId: null,
      cloudSync: false,
      lotSummaries: [],
      past: [],
      future: [],
      configure: (input) =>
        set({
          configured: true,
          unit: input.unit,
          selected: null,
          future: [],
          lot: {
            name: input.name.trim() || "Back lot",
            widthFt: input.widthFt,
            depthFt: input.depthFt,
            soil: input.soil,
            placeId: input.placeId,
            zoneOverride: null,
            spots: input.typical ? typicalSpots(input.widthFt, input.depthFt) : [],
            placed: [],
            budgetTotalUsd: null,
            budgetIncludesInstall: false,
          },
        }),
      setUnit: (unit) => set({ unit }),
      select: (selected) => set({ selected }),
      addPlant: (plantId, x, y) => {
        const id = uid();
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: {
              ...state.lot,
              placed: [...state.lot.placed, { id, plantId, x: snapHalf(x), y: snapHalf(y) }],
            },
            selected: { kind: "plant", id },
          };
        });
        return id;
      },
      movePlant: (id, x, y) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: {
              ...state.lot,
              placed: state.lot.placed.map((plant) =>
                plant.id === id ? { ...plant, x: snapHalf(x), y: snapHalf(y) } : plant,
              ),
            },
          };
        }),
      removePlant: (id) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: { ...state.lot, placed: state.lot.placed.filter((plant) => plant.id !== id) },
            selected: state.selected?.id === id ? null : state.selected,
          };
        }),
      duplicatePlant: (id) =>
        set((state) => {
          const source = state.lot.placed.find((plant) => plant.id === id);
          if (!source) return state;
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          const copy = {
            ...source,
            id: uid(),
            x: snapHalf(Math.min(source.x + 2, state.lot.widthFt)),
            y: snapHalf(Math.min(source.y + 2, state.lot.depthFt)),
          };
          return {
            past,
            future: [],
            lot: { ...state.lot, placed: [...state.lot.placed, copy] },
            selected: { kind: "plant", id: copy.id },
          };
        }),
      addSpot: (input) => {
        const id = uid();
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          const x = snapHalf(input.x);
          const y = snapHalf(input.y);
          const w = snapHalf(input.w);
          const h = snapHalf(input.h);
          const spot = {
            id,
            kind: input.kind,
            name: nextSpotName(state.lot, input.kind),
            x,
            y,
            w,
            h,
            sun: sunForNewSpot(state.lot, input.kind, x, y, w, h),
          };
          return {
            past,
            future: [],
            lot: { ...state.lot, spots: [...state.lot.spots, spot] },
            selected: { kind: "spot", id },
          };
        });
        return id;
      },
      updateSpot: (id, patch) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: {
              ...state.lot,
              spots: state.lot.spots.map((spot) => (spot.id === id ? { ...spot, ...patch } : spot)),
            },
          };
        }),
      moveSpot: (id, x, y) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: {
              ...state.lot,
              spots: state.lot.spots.map((spot) =>
                spot.id === id ? { ...spot, x: snapHalf(x), y: snapHalf(y) } : spot,
              ),
            },
          };
        }),
      removeSpot: (id) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: { ...state.lot, spots: state.lot.spots.filter((spot) => spot.id !== id) },
            selected: state.selected?.id === id ? null : state.selected,
          };
        }),
      duplicateSpot: (id) =>
        set((state) => {
          const source = state.lot.spots.find((spot) => spot.id === id);
          if (!source) return state;
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          const copy = {
            ...source,
            id: uid(),
            x: snapHalf(Math.min(Math.max(source.x + 2, 0), Math.max(state.lot.widthFt - source.w, 0))),
            y: snapHalf(Math.min(Math.max(source.y + 2, 0), Math.max(state.lot.depthFt - source.h, 0))),
          };
          return {
            past,
            future: [],
            lot: { ...state.lot, spots: [...state.lot.spots, copy] },
            selected: { kind: "spot", id: copy.id },
          };
        }),
      bringSpotToFront: (id) =>
        set((state) => {
          const source = state.lot.spots.find((spot) => spot.id === id);
          if (!source || state.lot.spots[state.lot.spots.length - 1]?.id === id) return state;
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: {
              ...state.lot,
              spots: [...state.lot.spots.filter((spot) => spot.id !== id), source],
            },
          };
        }),
      setLotMeta: (patch) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          const lot = { ...state.lot, ...patch };
          if (patch.widthFt != null || patch.depthFt != null) {
            lot.placed = state.lot.placed.filter(
              (plant) => plant.x >= 0 && plant.y >= 0 && plant.x <= lot.widthFt && plant.y <= lot.depthFt,
            );
            lot.spots = state.lot.spots.filter(
              (spot) => spot.x < lot.widthFt && spot.y < lot.depthFt && spot.x + spot.w > 0 && spot.y + spot.h > 0,
            );
          }
          const selectedGone =
            state.selected &&
            ((state.selected.kind === "plant" && !lot.placed.some((plant) => plant.id === state.selected?.id)) ||
              (state.selected.kind === "spot" && !lot.spots.some((spot) => spot.id === state.selected?.id)));
          return {
            past,
            future: [],
            lot,
            selected: selectedGone ? null : state.selected,
          };
        }),
      addPlacements: (items) =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: {
              ...state.lot,
              placed: [
                ...state.lot.placed,
                ...items.map((item) => ({
                  id: uid(),
                  plantId: item.plantId,
                  x: snapHalf(item.x),
                  y: snapHalf(item.y),
                })),
              ],
            },
          };
        }),
      clearPlants: () =>
        set((state) => {
          const past = [
            ...state.past,
            { configured: state.configured, unit: state.unit, lot: state.lot, selected: state.selected },
          ];
          return {
            past,
            future: [],
            lot: { ...state.lot, placed: [] },
            selected: state.selected?.kind === "plant" ? null : state.selected,
          };
        }),
      reset: () =>
        set((state) => {
          const keepBoundId = state.cloudSync && state.activeLotId != null;
          return {
            configured: false,
            selected: null,
            lot: emptyLot(),
            activeLotId: keepBoundId ? state.activeLotId : null,
            cloudSync: state.cloudSync,
            past: [],
            future: [],
          };
        }),
      applyServerLot: (id, payload) =>
        set({
          activeLotId: id,
          cloudSync: true,
          configured: payload.configured,
          unit: payload.unit,
          lot: payload.lot,
          selected: null,
          past: [],
          future: [],
        }),
      setLotSummaries: (items) => set({ lotSummaries: items }),
      setActiveLotId: (id) => set({ activeLotId: id }),
      setCloudSync: (enabled) => {
        if (!api.persist.hasHydrated()) return;
        set({ cloudSync: enabled });
      },
      undo: () => {
        const s = api.getState();
        const prev = s.past[s.past.length - 1];
        if (!prev) return;
        api.setState({
          future: [
            ...s.future,
            { configured: s.configured, unit: s.unit, lot: s.lot, selected: s.selected },
          ],
          past: s.past.slice(0, -1),
          configured: prev.configured,
          unit: prev.unit,
          lot: prev.lot,
          selected: prev.selected,
        });
      },
      redo: () => {
        const s = api.getState();
        const next = s.future[s.future.length - 1];
        if (!next) return;
        api.setState({
          past: [
            ...s.past,
            { configured: s.configured, unit: s.unit, lot: s.lot, selected: s.selected },
          ],
          future: s.future.slice(0, -1),
          configured: next.configured,
          unit: next.unit,
          lot: next.lot,
          selected: next.selected,
        });
      },
    }),
    {
      name: "plotline.v1",
      version: 2,
      skipHydration: true,
      partialize: (state) => ({
        configured: state.configured,
        unit: state.unit,
        lot: state.lot,
        selected: state.selected,
        activeLotId: state.activeLotId,
        cloudSync: state.cloudSync,
      }),
      migrate: (persisted, fromVersion) => {
        const state = persisted as { lot?: Lot };
        if (fromVersion < 2 && state.lot?.spots) {
          state.lot = {
            ...state.lot,
            spots: state.lot.spots.map((spot) => ({
              ...spot,
              kind: normalizeSpotKind(spot.kind as SpotKind | "structure"),
            })),
          };
        }
        return persisted as typeof persisted;
      },
    },
  ),
);
