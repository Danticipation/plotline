import { useRef, useState } from "react";
import { X } from "lucide-react";
import type { LotSyncApi } from "@/hooks/lot-sync-context";
import { PLACES, getPlace } from "@/lib/climate";
import { downloadDataUrl, renderPlanToDataUrl } from "@/lib/export-plan-png";
import { fromDisplay, toDisplay } from "@/lib/format";
import { downloadLotBackup, parseBackupText } from "@/lib/lot-backup";
import { currentLotPayload } from "@/lib/lot-payload";
import { FREE_LOT_LIMIT } from "@/lib/plotline-limits";
import { createShare, revokeShare } from "@/lib/share.functions";
import { upsertLot } from "@/lib/lots.functions";
import { ACTIVE_LOT_KEY } from "@/hooks/use-lot-sync";
import { usePlot } from "@/lib/store";
import type { Soil, Unit } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { SignedIn } from "@/lib/auth/gates";

const SOILS: { id: Soil; label: string }[] = [
  { id: "loam", label: "Loam" },
  { id: "clay", label: "Clay" },
  { id: "sand", label: "Sand" },
  { id: "unknown", label: "Unsure" },
];

const ZONES = Array.from({ length: 9 }, (_, index) => [`${index + 3}a`, `${index + 3}b`]).flat();

function formatLotUpdatedAt(value: string) {
  const normalized = value.replace(" ", "T").replace(/([+-]\d{2})$/, "Z");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function LotDialog({ onClose, lotSync }: { onClose: () => void; lotSync?: LotSyncApi | null }) {
  const lot = usePlot((state) => state.lot);
  const cloudSync = usePlot((state) => state.cloudSync);
  const lotSummaries = usePlot((state) => state.lotSummaries);
  const activeLotId = usePlot((state) => state.activeLotId);
  const [lotError, setLotError] = useState("");
  const unit = usePlot((state) => state.unit);
  const setUnit = usePlot((state) => state.setUnit);
  const setLotMeta = usePlot((state) => state.setLotMeta);
  const clearPlants = usePlot((state) => state.clearPlants);
  const reset = usePlot((state) => state.reset);
  const [name, setName] = useState(lot.name);
  const [width, setWidth] = useState(String(Math.round(toDisplay(lot.widthFt, unit) * 10) / 10));
  const [depth, setDepth] = useState(String(Math.round(toDisplay(lot.depthFt, unit) * 10) / 10));
  const [northDeg, setNorthDeg] = useState<0 | 90 | 180 | 270>(lot.northDeg ?? 0);
  const [placeId, setPlaceId] = useState(lot.placeId);
  const [soil, setSoil] = useState<Soil>(lot.soil);
  const [zone, setZone] = useState(lot.zoneOverride ?? "");
  const [budget, setBudget] = useState(
    lot.budgetTotalUsd != null && lot.budgetTotalUsd > 0 ? String(lot.budgetTotalUsd) : "",
  );
  const [includeInstall, setIncludeInstall] = useState(lot.budgetIncludesInstall);
  const [budgetPlants, setBudgetPlants] = useState(
    lot.budgetPlantsUsd != null && lot.budgetPlantsUsd > 0 ? String(lot.budgetPlantsUsd) : "",
  );
  const [budgetHardscape, setBudgetHardscape] = useState(
    lot.budgetHardscapeUsd != null && lot.budgetHardscapeUsd > 0 ? String(lot.budgetHardscapeUsd) : "",
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [shareBusy, setShareBusy] = useState(false);
  const [importNote, setImportNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const place = getPlace(placeId);

  function apply() {
    const widthFt = fromDisplay(Number(width), unit);
    const depthFt = fromDisplay(Number(depth), unit);
    if (!Number.isFinite(widthFt) || !Number.isFinite(depthFt) || widthFt < 10 || depthFt < 10 || widthFt > 400 || depthFt > 400) {
      setError("Keep each side between 10 and 400 feet.");
      return;
    }
    const budgetParsed = budget.trim() === "" ? null : Number(budget.replace(/,/g, ""));
    const plantsParsed = budgetPlants.trim() === "" ? null : Number(budgetPlants.replace(/,/g, ""));
    const hardscapeParsed = budgetHardscape.trim() === "" ? null : Number(budgetHardscape.replace(/,/g, ""));
    if (
      [budgetParsed, plantsParsed, hardscapeParsed].some(
        (value) => value != null && (!Number.isFinite(value) || value < 0),
      )
    ) {
      setError("Budgets must be positive numbers or blank.");
      return;
    }
    setLotMeta({
      name: name.trim() || "Back lot",
      widthFt: Math.round(widthFt * 2) / 2,
      depthFt: Math.round(depthFt * 2) / 2,
      northDeg,
      placeId,
      soil,
      zoneOverride: zone || null,
      budgetTotalUsd: budgetParsed,
      budgetPlantsUsd: plantsParsed,
      budgetHardscapeUsd: hardscapeParsed,
      budgetIncludesInstall: includeInstall,
    });
    onClose();
  }

  function changeUnit(next: Unit) {
    if (next === unit) return;
    const widthFt = fromDisplay(Number(width), unit);
    const depthFt = fromDisplay(Number(depth), unit);
    setUnit(next);
    if (Number.isFinite(widthFt)) setWidth(String(Math.round(toDisplay(widthFt, next) * 10) / 10));
    if (Number.isFinite(depthFt)) setDepth(String(Math.round(toDisplay(depthFt, next) * 10) / 10));
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="lot-title">
      <div className="max-h-5/6 w-full overflow-y-auto border border-line bg-paper p-5 sm:max-w-lg sm:rounded-lg">
        <div className="flex items-start gap-3">
          <h2 id="lot-title" className="font-display text-3xl leading-none">The lot</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="ml-auto inline-flex size-11 items-center justify-center rounded-md border border-line">
            <X className="size-4" />
          </button>
        </div>
        {cloudSync && lotSync && (
          <div className="mt-4 space-y-2 border-b border-line pb-4">
            {FREE_LOT_LIMIT === 1 && lotSummaries.length >= 1 ? (
              <>
                <p className="text-sm text-muted">Your plan syncs to your account.</p>
                <ul className="max-h-32 space-y-1 overflow-y-auto">
                  {lotSummaries.map((item) => (
                    <li key={item.id} className="flex items-stretch gap-1">
                      <button
                        type="button"
                        onClick={() => { if (item.id !== activeLotId) void lotSync.switchLot(item.id).then(onClose); }}
                        className={`min-w-0 flex-1 rounded-md px-3 py-2 text-left text-sm ${item.id === activeLotId ? "bg-ink text-paper" : "border border-line"}`}
                      >
                        <span className="block">{item.name}</span>
                        {item.updatedAt ? <span className={`block text-xs ${item.id === activeLotId ? "text-paper" : "text-muted"}`}>{formatLotUpdatedAt(item.updatedAt)}</span> : null}
                      </button>
                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            aria-label={`Confirm delete ${item.name}`}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void lotSync.removeLot(item.id).catch(() => setLotError("Could not delete lot."));
                            }}
                            className="shrink-0 rounded-md bg-clay px-3 text-sm text-paper"
                          >
                            Delete?
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel delete"
                            onClick={() => setConfirmDeleteId(null)}
                            className="shrink-0 rounded-md border border-line px-3 text-sm"
                          >
                            Keep
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="shrink-0 rounded-md border border-line px-3 text-sm text-muted hover:text-clay"
                        >
                          Delete
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {lotError && <p className="text-sm text-clay">{lotError}</p>}
              </>
            ) : (
              <>
                <p className="text-sm font-medium">
                  Your lots ({lotSummaries.length}/{FREE_LOT_LIMIT})
                </p>
                <ul className="max-h-32 space-y-1 overflow-y-auto">
                  {lotSummaries.map((item) => (
                    <li key={item.id} className="flex items-stretch gap-1">
                      <button
                        type="button"
                        onClick={() => { if (item.id !== activeLotId) void lotSync.switchLot(item.id).then(onClose); }}
                        className={`min-w-0 flex-1 rounded-md px-3 py-2 text-left text-sm ${item.id === activeLotId ? "bg-ink text-paper" : "border border-line"}`}
                      >
                        {item.name}
                      </button>
                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            aria-label={`Confirm delete ${item.name}`}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void lotSync.removeLot(item.id).catch(() => setLotError("Could not delete lot."));
                            }}
                            className="shrink-0 rounded-md bg-clay px-3 text-sm text-paper"
                          >
                            Delete?
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel delete"
                            onClick={() => setConfirmDeleteId(null)}
                            className="shrink-0 rounded-md border border-line px-3 text-sm"
                          >
                            Keep
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="shrink-0 rounded-md border border-line px-3 text-sm text-muted hover:text-clay"
                        >
                          Delete
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled={lotSummaries.length >= FREE_LOT_LIMIT}
                  onClick={() => {
                    setLotError("");
                    void lotSync
                      .createLot()
                      .then(onClose)
                      .catch((error: unknown) => {
                        setLotError(error instanceof Error ? error.message : "Could not create lot.");
                      });
                  }}
                >
                  New lot
                </Button>
                {lotError && <p className="text-sm text-clay">{lotError}</p>}
              </>
            )}
            <p className="text-sm text-muted">
              Autosave: {lotSync.saveStatus === "saving" ? "Saving…" : lotSync.saveStatus === "saved" ? "Saved" : lotSync.saveStatus === "error" ? "Failed" : "Not saving"}
            </p>
          </div>
        )}
        <label className="mt-4 block text-sm">
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss" />
        </label>
        <div className="flex gap-2 pt-3">
          {(["ft", "m"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={unit === item} onClick={() => changeUnit(item)} className={`h-11 rounded-md px-4 text-sm ${unit === item ? "bg-ink text-paper" : "border border-line"}`}>
              {item}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-3">
          <label className="text-sm">
            Width
            <input inputMode="decimal" value={width} onChange={(event) => setWidth(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 tabular-nums outline-none focus:border-moss" />
          </label>
          <label className="text-sm">
            Depth
            <input inputMode="decimal" value={depth} onChange={(event) => setDepth(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 tabular-nums outline-none focus:border-moss" />
          </label>
        </div>
        <p className="pt-2 text-xs text-muted tabular-nums">
          Area{" "}
          {Number.isFinite(fromDisplay(Number(width), unit)) && Number.isFinite(fromDisplay(Number(depth), unit))
            ? unit === "ft"
              ? `${Math.round(fromDisplay(Number(width), unit) * fromDisplay(Number(depth), unit)).toLocaleString()} sq ft`
              : `${Math.round(toDisplay(fromDisplay(Number(width), unit), unit) * toDisplay(fromDisplay(Number(depth), unit), unit)).toLocaleString()} sq m`
            : "—"}
          . Plants that land outside a smaller lot get removed.
        </p>
        <label className="mt-4 block text-sm">
          North points
          <select
            value={northDeg}
            onChange={(event) => setNorthDeg(Number(event.target.value) as 0 | 90 | 180 | 270)}
            className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss"
          >
            <option value={0}>Up on the plan (north up)</option>
            <option value={90}>Right on the plan (north right)</option>
            <option value={180}>Down on the plan (north down)</option>
            <option value={270}>Left on the plan (north left)</option>
          </select>
        </label>
        <label className="mt-4 block text-sm">
          City
          <select value={placeId} onChange={(event) => setPlaceId(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss">
            {PLACES.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="mt-3 block text-sm">
          Zone override
          <select value={zone} onChange={(event) => setZone(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss">
            <option value="">Use {place?.zone ?? "the city zone"}</option>
            {ZONES.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="mt-4 block text-sm">
          Total budget (USD)
          <input
            inputMode="decimal"
            placeholder="Optional"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 tabular-nums outline-none focus:border-moss"
          />
        </label>
        <div className="grid grid-cols-2 gap-3 pt-3">
          <label className="text-sm">
            Landscape budget — plants (USD)
            <input
              inputMode="decimal"
              placeholder="Optional"
              value={budgetPlants}
              onChange={(event) => setBudgetPlants(event.target.value)}
              className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 tabular-nums outline-none focus:border-moss"
            />
          </label>
          <label className="text-sm">
            Hardscape budget (USD)
            <input
              inputMode="decimal"
              placeholder="Optional"
              value={budgetHardscape}
              onChange={(event) => setBudgetHardscape(event.target.value)}
              className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 tabular-nums outline-none focus:border-moss"
            />
          </label>
        </div>
        <p className="pt-1 text-xs text-muted">Separate caps are optional. Leave blank to use only the total above.</p>
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={includeInstall}
            onChange={(event) => setIncludeInstall(event.target.checked)}
            className="size-4 rounded border border-line"
          />
          Include typical install labor in the estimate
        </label>
        <p className="pt-1 text-xs text-muted">The budget bar updates as you add plants and hardscape. It does not call the assistant.</p>
        <div className="grid grid-cols-4 gap-1 pt-4">
          {SOILS.map((item) => (
            <button key={item.id} type="button" aria-pressed={soil === item.id} onClick={() => setSoil(item.id)} className={`h-11 rounded-md text-sm ${soil === item.id ? "bg-ink text-paper" : "border border-line"}`}>
              {item.label}
            </button>
          ))}
        </div>
        {error && <p className="pt-3 text-sm text-clay">{error}</p>}
        <Button variant="primary" className="mt-4 w-full" onClick={apply}>Save the lot</Button>
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <p className="text-sm font-medium">Backup & share</p>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => {
              const current = usePlot.getState().lot;
              const dataUrl = renderPlanToDataUrl(current, unit);
              const slug = current.name.trim().replace(/[^\w.-]+/g, "-") || "plotline-lot";
              downloadDataUrl(dataUrl, `${slug}-plan.png`);
            }}
          >
            Download plan (PNG)
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => downloadLotBackup(currentLotPayload())}>
            Download backup (JSON)
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setImportNote("");
              void file
                .text()
                .then(async (text) => {
                  const payload = parseBackupText(text);
                  const state = usePlot.getState();
                  if (state.cloudSync) {
                    const record = await upsertLot({
                      data: {
                        id: state.activeLotId ?? undefined,
                        payload,
                      },
                    });
                    state.applyServerLot(record.id, record.payload);
                    setImportNote("Backup imported and saved to your account.");
                  } else {
                    usePlot.setState({
                      cloudSync: false,
                      activeLotId: null,
                      configured: payload.configured,
                      unit: payload.unit,
                      lot: payload.lot,
                      selected: null,
                    });
                    setImportNote("Backup imported on this device.");
                  }
                })
                .catch(() => setImportNote("Could not read that file. Use a Plotline .json backup."));
            }}
          />
          <Button variant="ghost" className="w-full" onClick={() => fileRef.current?.click()}>
            Import backup (JSON)
          </Button>
          {importNote && <p className="text-sm text-muted">{importNote}</p>}
          <SignedIn>
            {activeLotId && (
              <>
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled={shareBusy}
                  onClick={() => {
                    setShareBusy(true);
                    void createShare({ data: { lotId: activeLotId } })
                      .then(({ token }) => {
                        const url = `${window.location.origin}/s/${token}`;
                        setShareUrl(url);
                        void navigator.clipboard.writeText(url);
                      })
                      .catch(() => setShareUrl(""))
                      .finally(() => setShareBusy(false));
                  }}
                >
                  {shareBusy ? "Creating link…" : "Copy share link"}
                </Button>
                {shareUrl && (
                  <p className="break-all text-xs text-muted">
                    Link copied:{" "}
                    <a href={shareUrl} className="text-moss underline">
                      {shareUrl}
                    </a>
                  </p>
                )}
                <Button
                  variant="ghost"
                  className="w-full text-sm text-muted"
                  onClick={() => {
                    if (!activeLotId) return;
                    void revokeShare({ data: { lotId: activeLotId } }).then(() => setShareUrl(""));
                  }}
                >
                  Revoke share link
                </Button>
              </>
            )}
          </SignedIn>
        </div>
        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
          {confirmClear ? (
            <Button variant="clay" onClick={() => { clearPlants(); setConfirmClear(false); }}>Confirm, pull every plant</Button>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmClear(true)}>Pull every plant</Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              const { cloudSync, activeLotId } = usePlot.getState();
              reset();
              if (!cloudSync || !activeLotId) {
                localStorage.removeItem(ACTIVE_LOT_KEY);
              }
              onClose();
            }}
          >
            Start a different lot
          </Button>
        </div>
      </div>
    </div>
  );
}
