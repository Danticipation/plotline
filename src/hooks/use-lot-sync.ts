import { useCallback, useEffect, useRef, useState } from "react";
// Keepalive POST must not import the Start client-core barrel (Node ALS).
import { defaultSerovalPlugins } from "@tanstack/router-core/ssr/client";
import { toJSON } from "seroval";
import { authEnabled, getBearerToken } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteLot, duplicateLot as duplicateLotServer, getLot, listLots, upsertLot } from "@/lib/lots.functions";
import { currentLotPayload } from "@/lib/lot-payload";
import { usePlot } from "@/lib/store";

const DEBOUNCE_MS = 1500;
export const ACTIVE_LOT_KEY = "plotline.activeLotId";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

function resolveUpsertLotId(state: ReturnType<typeof usePlot.getState>): string | undefined {
  if (state.activeLotId) return state.activeLotId;
  if (!state.cloudSync || state.lotSummaries.length !== 1) return undefined;
  return state.lotSummaries[0]?.id;
}
/** Chrome refuses keepalive bodies above 64KB. Stay under that and use a normal POST. */
const KEEPALIVE_BODY_LIMIT = 60_000;

type LotWrite = {
  id?: string;
  payload: ReturnType<typeof currentLotPayload>;
};

type SavedLotOffer = {
  id: string;
  name: string;
};

function whenPlotHydrated(): Promise<void> {
  if (typeof window === "undefined" || usePlot.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = usePlot.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
    if (usePlot.persist.hasHydrated()) {
      unsub();
      resolve();
    }
  });
}

/**
 * pagehide discards the document before upsertLot's awaited serialization
 * reaches fetch. Post the same server-fn body synchronously with keepalive.
 */
function postLotKeepalive(data: LotWrite): Promise<Response> | null {
  let body: string;
  try {
    body = JSON.stringify(
      toJSON(
        {
          data,
          context: { bearerToken: getBearerToken() ?? undefined },
        },
        { plugins: defaultSerovalPlugins },
      ),
    );
  } catch (error) {
    console.error("lot sync failed", error);
    return null;
  }
  if (body.length > KEEPALIVE_BODY_LIMIT) return null;
  return fetch(upsertLot.url, {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      accept: "application/x-tss-framed, application/x-ndjson, application/json",
      "x-tsr-serverFn": "true",
    },
    body,
  });
}

export function useLotSync() {
  const { user, isPending } = useCurrentUserState();
  const [importOffer, setImportOffer] = useState(false);
  const [replaceOffer, setReplaceOffer] = useState<SavedLotOffer | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const replaceOfferRef = useRef(replaceOffer);
  const syncReady = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bootstrapping = useRef(false);
  const choosing = useRef(false);
  replaceOfferRef.current = replaceOffer;

  const pauseCloudWrites = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    syncReady.current = false;
    usePlot.getState().setCloudSync(false);
  }, []);

  const flushSave = useCallback(async () => {
    if (!authEnabled || !user) return;
    const state = usePlot.getState();
    if (!state.cloudSync || !state.configured) return;
    setSaveStatus("saving");
    const payload = currentLotPayload();
    const lotId = resolveUpsertLotId(state);
    try {
      const record = await upsertLot({
        data: {
          id: lotId,
          payload,
        },
      });
      if (!usePlot.getState().activeLotId) {
        usePlot.getState().setActiveLotId(record.id);
        localStorage.setItem(ACTIVE_LOT_KEY, record.id);
      }
      const catalog = await listLots();
      usePlot.getState().setLotSummaries(catalog);
      setSaveStatus("saved");
    } catch (error) {
      console.error("lot sync failed", error);
      setSaveStatus("error");
    }
  }, [user]);

  const flushSaveRef = useRef(flushSave);
  const userRef = useRef(user);
  flushSaveRef.current = flushSave;
  userRef.current = user;

  const scheduleSave = useCallback(() => {
    if (!syncReady.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void flushSave();
    }, DEBOUNCE_MS);
  }, [flushSave]);

  const bootstrap = useCallback(async () => {
    if (bootstrapping.current) return;
    bootstrapping.current = true;
    try {
      const catalogPromise = listLots();
      await whenPlotHydrated();
      const catalog = await catalogPromise;
      usePlot.getState().setLotSummaries(catalog);

      const settleLocalLot = () => {
        const local = usePlot.getState();
        const linked = local.activeLotId != null && catalog.some((item) => item.id === local.activeLotId);
        if (local.configured && catalog.length > 0 && (!linked || !local.cloudSync)) {
          const preferred = localStorage.getItem(ACTIVE_LOT_KEY);
          const cloud =
            (local.activeLotId ? catalog.find((item) => item.id === local.activeLotId) : undefined) ??
            (preferred ? catalog.find((item) => item.id === preferred) : undefined) ??
            catalog[0];
          if (cloud) {
            if (local.activeLotId) {
              usePlot.getState().setActiveLotId(null);
              localStorage.removeItem(ACTIVE_LOT_KEY);
            }
            pauseCloudWrites();
            setReplaceOffer({ id: cloud.id, name: cloud.name });
            return true;
          }
        }
        if (catalog.length === 0) {
          if (local.configured) {
            if (local.activeLotId) {
              usePlot.getState().setActiveLotId(null);
              localStorage.removeItem(ACTIVE_LOT_KEY);
            }
            setImportOffer(true);
            pauseCloudWrites();
            return true;
          }
          usePlot.getState().setCloudSync(true);
          syncReady.current = true;
          return true;
        }
        return false;
      };

      if (settleLocalLot()) return;

      usePlot.getState().setCloudSync(true);

      const preferred = localStorage.getItem(ACTIVE_LOT_KEY);
      const activeId =
        (preferred && catalog.some((item) => item.id === preferred) ? preferred : null) ?? catalog[0].id;
      const record = await getLot({ data: { id: activeId } });
      // The visitor may have finished setup while getLot was in flight.
      if (settleLocalLot()) return;
      if (record) {
        const latest = usePlot.getState();
        if (latest.configured && !record.payload.configured) {
          syncReady.current = true;
          return;
        }
        usePlot.getState().applyServerLot(record.id, record.payload);
        setSaveStatus("saved");
        localStorage.setItem(ACTIVE_LOT_KEY, record.id);
      }
      syncReady.current = true;
    } catch (error) {
      console.error("lot bootstrap failed", error);
      usePlot.getState().setCloudSync(false);
    } finally {
      bootstrapping.current = false;
    }
  }, [pauseCloudWrites]);

  useEffect(() => {
    if (!authEnabled) return;
    if (isPending) return;
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      if (!user) {
        syncReady.current = false;
        usePlot.getState().setCloudSync(false);
        setImportOffer(false);
        setReplaceOffer(null);
        return;
      }
      void bootstrap();
    };
    if (usePlot.persist.hasHydrated()) {
      start();
      return () => {
        cancelled = true;
      };
    }
    const unsub = usePlot.persist.onFinishHydration(start);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authEnabled, bootstrap, isPending, user]);

  useEffect(() => {
    if (!authEnabled || !user) return;
    return usePlot.subscribe((state, prev) => {
      if (!state.cloudSync) return;
      if (
        state.lot === prev.lot &&
        state.unit === prev.unit &&
        state.configured === prev.configured
      ) {
        return;
      }
      scheduleSave();
    });
  }, [authEnabled, scheduleSave, user]);

  useEffect(() => {
    const flushPending = () => {
      if (!saveTimer.current) return;
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      if (!authEnabled || !userRef.current) return;
      const state = usePlot.getState();
      if (!state.cloudSync || !state.configured) return;
      const data: LotWrite = {
        id: resolveUpsertLotId(state),
        payload: currentLotPayload(),
      };
      const sent = postLotKeepalive(data);
      if (!sent) {
        void flushSaveRef.current();
        return;
      }
      void sent
        .then(async (response) => {
          if (!response.ok) {
            console.error("lot sync failed", response.status);
            return;
          }
          await response.text().catch(() => undefined);
          if (data.id) {
            if (!usePlot.getState().activeLotId) {
              usePlot.getState().setActiveLotId(data.id);
              localStorage.setItem(ACTIVE_LOT_KEY, data.id);
            }
            return;
          }
          if (usePlot.getState().activeLotId) return;
          const previousIds = new Set(usePlot.getState().lotSummaries.map((item) => item.id));
          const catalog = await listLots();
          usePlot.getState().setLotSummaries(catalog);
          const created = catalog.find((item) => !previousIds.has(item.id));
          if (!created || usePlot.getState().activeLotId) return;
          usePlot.getState().setActiveLotId(created.id);
          localStorage.setItem(ACTIVE_LOT_KEY, created.id);
        })
        .catch((error) => {
          console.error("lot sync failed", error);
        });
    };

    const onPageHide = () => flushPending();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      flushPending();
    };
  }, []);

  const importLocalLot = useCallback(async () => {
    const state = usePlot.getState();
    if (!state.configured) {
      setImportOffer(false);
      return;
    }
    try {
      const record = await upsertLot({
        data: { payload: currentLotPayload() },
      });
      usePlot.getState().applyServerLot(record.id, record.payload);
      localStorage.setItem(ACTIVE_LOT_KEY, record.id);
      const catalog = await listLots();
      usePlot.getState().setLotSummaries(catalog);
      setSaveStatus("saved");
      syncReady.current = true;
      setImportOffer(false);
    } catch (error) {
      console.error("import lot failed", error);
    }
  }, []);

  const dismissImport = useCallback(() => {
    pauseCloudWrites();
    setImportOffer(false);
  }, [pauseCloudWrites]);

  const keepDeviceLot = useCallback(async () => {
    const offer = replaceOfferRef.current;
    if (!offer || choosing.current || !usePlot.getState().configured) return;
    choosing.current = true;
    try {
      const record = await upsertLot({
        data: { id: offer.id, payload: currentLotPayload() },
      });
      usePlot.getState().applyServerLot(record.id, record.payload);
      localStorage.setItem(ACTIVE_LOT_KEY, record.id);
      const catalog = await listLots();
      usePlot.getState().setLotSummaries(catalog);
      setSaveStatus("saved");
      syncReady.current = true;
      setReplaceOffer(null);
    } catch (error) {
      console.error("replace lot failed", error);
    } finally {
      choosing.current = false;
    }
  }, []);

  const useAccountLot = useCallback(async () => {
    const offer = replaceOfferRef.current;
    if (!offer || choosing.current) return;
    choosing.current = true;
    try {
      const record = await getLot({ data: { id: offer.id } });
      if (!record) return;
      usePlot.getState().applyServerLot(record.id, record.payload);
      setSaveStatus("saved");
      localStorage.setItem(ACTIVE_LOT_KEY, record.id);
      syncReady.current = true;
      setReplaceOffer(null);
    } catch (error) {
      console.error("load account lot failed", error);
    } finally {
      choosing.current = false;
    }
  }, []);

  const dismissReplace = useCallback(() => {
    if (choosing.current) return;
    pauseCloudWrites();
    setReplaceOffer(null);
  }, [pauseCloudWrites]);

  const switchLot = useCallback(async (id: string) => {
    if (id === usePlot.getState().activeLotId) return;
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await flushSave();
    const record = await getLot({ data: { id } });
    if (!record) return;
    usePlot.getState().applyServerLot(record.id, record.payload);
    localStorage.setItem(ACTIVE_LOT_KEY, record.id);
  }, [flushSave]);

  const createLot = useCallback(async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await flushSave();
    const empty = {
      configured: false,
      unit: usePlot.getState().unit,
      lot: {
        name: "New lot",
        widthFt: 60,
        depthFt: 80,
        soil: "loam" as const,
        placeId: "corvallis",
        zoneOverride: null,
        spots: [],
        placed: [],
        budgetTotalUsd: null,
        budgetIncludesInstall: false,
      },
    };
    try {
      const record = await upsertLot({ data: { payload: empty } });
      usePlot.getState().applyServerLot(record.id, record.payload);
      localStorage.setItem(ACTIVE_LOT_KEY, record.id);
      const catalog = await listLots();
      usePlot.getState().setLotSummaries(catalog);
      setSaveStatus("saved");
    } catch (error) {
      console.error("create lot failed", error);
      throw error;
    }
  }, [flushSave]);

  const removeLot = useCallback(
    async (id: string) => {
      await deleteLot({ data: { id } });
      const catalog = await listLots();
      usePlot.getState().setLotSummaries(catalog);
      const active = usePlot.getState().activeLotId;
      if (active === id) {
        if (catalog[0]) {
          await switchLot(catalog[0].id);
        } else {
          usePlot.getState().reset();
          usePlot.getState().setActiveLotId(null);
          localStorage.removeItem(ACTIVE_LOT_KEY);
          usePlot.getState().setCloudSync(true);
          syncReady.current = true;
        }
      }
    },
    [switchLot],
  );

  const duplicateLot = useCallback(async (id: string) => {
    const copy = await duplicateLotServer({ data: { id } });
    const catalog = await listLots();
    usePlot.getState().setLotSummaries(catalog);
    usePlot.getState().applyServerLot(copy.id, copy.payload);
    setSaveStatus("saved");
    localStorage.setItem(ACTIVE_LOT_KEY, copy.id);
  }, []);

  return {
    importOffer,
    importLocalLot,
    dismissImport,
    replaceOffer,
    keepDeviceLot,
    useAccountLot,
    dismissReplace,
    switchLot,
    createLot,
    removeLot,
    duplicateLot,
    saveStatus,
  };
}