import { useState } from "react";
import { advisePlaced, lotReview } from "@/lib/advice";
import { getPlace } from "@/lib/climate";
import { cn } from "@/lib/cn";
import { formatFt, fromDisplay, snapHalf, toDisplay } from "@/lib/format";
import { KIND_LABEL, getPlant, type Plant } from "@/lib/plants";
import { usePlot } from "@/lib/store";
import { isBuildingKind, type Spot, type Sun, type Unit, type Verdict } from "@/lib/types";
import { BudgetBar } from "@/components/budget-bar";
import { Button } from "@/components/ui/button";

function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function NudgePad({ label, onMove }: { label: string; onMove: (dx: number, dy: number) => void }) {
  const step = 0.5;
  const buttons: { dir: string; dx: number; dy: number; area: string }[] = [
    { dir: "up", dx: 0, dy: -step, area: "col-start-2 row-start-1" },
    { dir: "left", dx: -step, dy: 0, area: "col-start-1 row-start-2" },
    { dir: "right", dx: step, dy: 0, area: "col-start-3 row-start-2" },
    { dir: "down", dx: 0, dy: step, area: "col-start-2 row-start-3" },
  ];
  return (
    <div className="flex items-center gap-3">
      <div className="grid grid-cols-3 grid-rows-3 gap-1" role="group" aria-label={label}>
        {buttons.map((b) => (
          <button
            key={b.dir}
            type="button"
            aria-label={`${label} ${b.dir}`}
            onClick={() => onMove(b.dx, b.dy)}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-md border border-line bg-paper text-base text-ink active:bg-paper-deep",
              b.area,
            )}
          >
            {b.dir === "up" ? "↑" : b.dir === "down" ? "↓" : b.dir === "left" ? "←" : "→"}
          </button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Fine tune {label.replace("Nudge ", "")} position in half-foot steps.
      </p>
    </div>
  );
}

const SUNS: { id: Sun; label: string }[] = [
  { id: "full", label: "Full sun" },
  { id: "part", label: "Part shade" },
  { id: "shade", label: "Shade" },
];

export function VerdictBar({ onOpen }: { onOpen: () => void }) {
  const lot = usePlot((state) => state.lot);
  const selected = usePlot((state) => state.selected);
  const review = lotReview(lot);
  let badge: Verdict | null = null;
  let text = "Drag a plant onto the lot. Circles are mature size.";
  if (selected?.kind === "plant") {
    const placed = lot.placed.find((plant) => plant.id === selected.id);
    const advice = placed ? advisePlaced(placed, lot) : null;
    const plant = placed ? getPlant(placed.plantId) : null;
    if (advice && plant) {
      badge = advice.verdict;
      text = advice.headline;
    }
  } else if (selected?.kind === "spot") {
    const spot = lot.spots.find((item) => item.id === selected.id);
    if (spot) text = `${spot.name}. ${spot.sun === "full" ? "Full sun" : spot.sun === "part" ? "Part shade" : "Shade"}.`;
  } else if (review.nos.length) {
    badge = "no";
    text = `${review.nos.length} ${review.nos.length === 1 ? "plant does" : "plants do"} not belong. Tap for why.`;
  } else if (lot.placed.length) {
    badge = "yes";
    text = `${lot.placed.length} planted. Nothing here is a hard no.`;
  }

  return (
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 border-t border-line bg-paper px-3 py-3 text-left transition-colors duration-150 hover:bg-paper-deep/50 xl:hidden">
      {badge && <Badge verdict={badge} />}
      <span className="line-clamp-2 text-sm leading-snug">{text}</span>
    </button>
  );
}

export function InspectorBody({ onAsk, onBudgetAsk }: { onAsk: () => void; onBudgetAsk?: () => void }) {
  const lot = usePlot((state) => state.lot);
  const unit = usePlot((state) => state.unit);
  const selected = usePlot((state) => state.selected);
  const removePlant = usePlot((state) => state.removePlant);
  const duplicatePlant = usePlot((state) => state.duplicatePlant);
  const movePlant = usePlot((state) => state.movePlant);
  const moveSpot = usePlot((state) => state.moveSpot);
  const removeSpot = usePlot((state) => state.removeSpot);
  const duplicateSpot = usePlot((state) => state.duplicateSpot);
  const bringSpotToFront = usePlot((state) => state.bringSpotToFront);
  const updateSpot = usePlot((state) => state.updateSpot);
  const select = usePlot((state) => state.select);
  const place = getPlace(lot.placeId);
  const zone = lot.zoneOverride || place?.zone;

  if (selected?.kind === "plant") {
    const placed = lot.placed.find((plant) => plant.id === selected.id);
    const plant = placed ? getPlant(placed.plantId) : null;
    const advice = placed ? advisePlaced(placed, lot) : null;
    if (!placed || !plant || !advice) return <p className="p-4 text-sm text-muted">That plant is gone.</p>;
    return (
      <div className="flex flex-col gap-3 p-4">
        <div className="rounded-lg bg-paper-deep/60 p-3">
          <p className="text-xs tracking-wide text-muted uppercase">What it is</p>
          <h2 className="font-display text-3xl leading-tight tracking-tight">{plant.name}</h2>
          <p className="text-sm text-muted italic">{plant.latin}</p>
          <p className="pt-2 text-sm leading-relaxed">{plant.note}</p>
          <p className="pt-2 text-sm text-muted">
            {KIND_LABEL[plant.kind]} · zones {plant.zoneMin}–{plant.zoneMax} · {sunWord(plant.sun)} · {plant.water} water
          </p>
        </div>
        <div className="rounded-lg bg-paper-deep/60 p-3">
          <p className="text-xs tracking-wide text-muted uppercase">Mature size</p>
          <p className="text-sm tabular-nums">
            {formatFt(plant.heightFt, unit, plant.heightFt < 1 ? 1 : 0)} tall · {formatFt(plant.spreadFt, unit, plant.spreadFt < 1 ? 1 : 0)} across
          </p>
          <p className="text-sm text-muted">Drawn at mature spread, to scale. Not a nursery pot.</p>
        </div>
        <div className="rounded-lg bg-paper-deep/60 p-3">
          <p className="text-xs tracking-wide text-muted uppercase">Should it go here</p>
          <div className="flex items-center gap-2 pt-1">
            <Badge verdict={advice.verdict} />
            {advice.spotName && <span className="text-sm text-muted">In the {advice.spotName.toLowerCase()}</span>}
          </div>
          <p className="pt-2 text-sm leading-relaxed">{advice.headline}</p>
          {advice.reasons.length > 1 && (
            <ul className="list-disc pt-2 pl-4 text-sm leading-relaxed text-muted">
              {advice.reasons.slice(1).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          {advice.nearest && (
            <p className="pt-2 text-sm text-muted">
              Nearest neighbor is the {advice.nearest.name.toLowerCase()}, {advice.nearest.feet} ft away.
            </p>
          )}
        </div>
        <NudgePad
          label="Nudge plant"
          onMove={(dx, dy) => {
            const x = snapHalf(clampNumber(placed.x + dx, 0, lot.widthFt));
            const y = snapHalf(clampNumber(placed.y + dy, 0, lot.depthFt));
            if (x !== placed.x || y !== placed.y) movePlant(placed.id, x, y);
          }}
        />
        <PlantCare plant={plant} />
        {plant.toxicity && (
          <div className="rounded-lg border border-clay/40 bg-paper-deep/60 p-3">
            <p className="text-xs tracking-wide text-muted uppercase">Safety</p>
            <p className="pt-1 text-sm leading-relaxed">{toxicityLine(plant.toxicity)}</p>
            {plant.toxicity.note && <p className="pt-1 text-sm text-muted">{plant.toxicity.note}</p>}
            <p className="pt-1 text-xs text-muted">A missing warning means unknown, not safe.</p>
          </div>
        )}
        {plant.regional && plant.regional.length > 0 && (
          <div className="rounded-lg bg-paper-deep/60 p-3">
            <p className="text-xs tracking-wide text-muted uppercase">Where it grows</p>
            <ul className="space-y-1 pt-1 text-sm leading-relaxed">
              {plant.regional.map((item, index) => (
                <li key={`${item.region}-${index}`}>{regionalLine(item)}</li>
              ))}
            </ul>
          </div>
        )}
        {plant.sources && plant.sources.length > 0 && (
          <p className="px-1 text-xs text-muted">
            Facts from {plant.sources.map((source) => source.org).join("; ")}.
            {plant.sources[0]?.accessed ? ` Accessed ${plant.sources[0].accessed}.` : ""}
          </p>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => duplicatePlant(placed.id)}>
            Make a copy
          </Button>
          <Button variant="clay" className="flex-1" onClick={() => removePlant(placed.id)}>
            Pull it out
          </Button>
        </div>
      </div>
    );
  }

  if (selected?.kind === "spot") {
    const spot = lot.spots.find((item) => item.id === selected.id);
    if (!spot) return <p className="p-4 text-sm text-muted">That spot is gone.</p>;
    const sunLocked =
      spot.kind === "house" ||
      spot.kind === "shop" ||
      spot.kind === "shed" ||
      spot.kind === "patio" ||
      spot.kind === "path" ||
      spot.kind === "water" ||
      spot.kind === "driveway" ||
      spot.kind === "gravel";
    return (
      <div className="flex flex-col gap-4 p-4">
        <div>
          <p className="text-xs tracking-wide text-muted uppercase">Spot</p>
          <input
            key={spot.id}
            defaultValue={spot.name}
            aria-label="Spot name"
            onBlur={(event) => updateSpot(spot.id, { name: event.target.value.trim().slice(0, 40) || spot.name })}
            className="mt-1 w-full border-b border-line bg-transparent font-display text-3xl outline-none focus:border-moss"
          />
          <p className="pt-2 text-sm text-muted tabular-nums">
            {formatFt(spot.w, unit)} wide · {formatFt(spot.h, unit)} deep
          </p>
          <SpotSizeFields key={spot.id} spot={spot} lotW={lot.widthFt} lotD={lot.depthFt} unit={unit} onApply={(patch) => updateSpot(spot.id, patch)} />
          <NudgePad
            label="Nudge spot"
            onMove={(dx, dy) => {
              const x = snapHalf(clampNumber(spot.x + dx, -spot.w + 2, lot.widthFt - 2));
              const y = snapHalf(clampNumber(spot.y + dy, -spot.h + 2, lot.depthFt - 2));
              if (x !== spot.x || y !== spot.y) moveSpot(spot.id, x, y);
            }}
          />
        </div>
        {!sunLocked && (
          <div>
            <p className="pb-2 text-xs tracking-wide text-muted uppercase">Sun in this spot</p>
            <div className="grid grid-cols-3 gap-1">
              {SUNS.map((sun) => (
                <button
                  key={sun.id}
                  type="button"
                  aria-pressed={spot.sun === sun.id}
                  onClick={() => updateSpot(spot.id, { sun: sun.id })}
                  className={cn("h-11 rounded-md text-sm", spot.sun === sun.id ? "bg-ink text-paper" : "border border-line")}
                >
                  {sun.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <p className="text-sm leading-relaxed text-muted">
          Drag plants into this spot, or drag them back to the list to pull them out. North of the house reads as shade.
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => duplicateSpot(spot.id)}>
            Make a copy
          </Button>
          <Button variant="ghost" className="flex-1" onClick={() => bringSpotToFront(spot.id)}>
            Bring to top
          </Button>
          <Button variant="clay" className="flex-1" onClick={() => removeSpot(spot.id)}>
            Remove spot
          </Button>
        </div>
      </div>
    );
  }

  const review = lotReview(lot);
  return (
    <div className="flex flex-col gap-4 p-4">
      <BudgetBar />
      <div>
        <p className="text-xs tracking-wide text-muted uppercase">This lot</p>
        <h2 className="font-display text-3xl leading-tight tracking-tight">{lot.name}</h2>
        <p className="pt-1 text-sm text-muted">
          {place?.name} · zone {zone} · {lot.soil} soil
        </p>
        {place && <p className="pt-2 text-sm leading-relaxed">{place.blurb}</p>}
        <p className="pt-2 text-sm tabular-nums text-muted">
          {formatFt(lot.widthFt, unit)} × {formatFt(lot.depthFt, unit)} · about {place?.rainIn} in of rain
        </p>
      </div>
      <div>
        <p className="text-sm leading-relaxed">
          {lot.placed.length === 0
            ? "Nothing planted yet. The circles you drop are mature spread, so a bad fit shows up before you dig."
            : review.nos.length
              ? `${review.nos.length} should come out. The rest can stay, with the notes on the marginal ones.`
              : review.marginals.length
                ? "No hard refusals. A few are marginal — open them before you commit."
                : "Everything planted can live in this climate, in the spot it sits."}
        </p>
        <ul className="pt-2">
          {review.nos.map((row) => (
            <li key={row.placed.id}>
              <button type="button" className="flex w-full items-start gap-2 py-2 text-left" onClick={() => select({ kind: "plant", id: row.placed.id })}>
                <Badge verdict="no" />
                <span className="text-sm">{row.plant.name}</span>
              </button>
            </li>
          ))}
          {review.marginals.map((row) => (
            <li key={row.placed.id}>
              <button type="button" className="flex w-full items-start gap-2 py-2 text-left" onClick={() => select({ kind: "plant", id: row.placed.id })}>
                <Badge verdict="marginal" />
                <span className="text-sm">{row.plant.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <Button variant="primary" onClick={onAsk}>
        Ask Plotline
      </Button>
      {onBudgetAsk && (
        <Button variant="ghost" onClick={onBudgetAsk}>
          Design my whole yard
        </Button>
      )}
    </div>
  );
}

function defaultWallHeightFt(spot: Spot): number {
  if (spot.kind === "shop") return 9.5;
  if (spot.kind === "shed") return 6.5;
  return Math.min(16, Math.max(13, Math.sqrt(spot.w * spot.h) * 0.28));
}

function SpotSizeFields({
  spot,
  lotW,
  lotD,
  unit,
  onApply,
}: {
  spot: Spot;
  lotW: number;
  lotD: number;
  unit: Unit;
  onApply: (patch: Partial<Spot>) => void;
}) {
  const building = isBuildingKind(spot.kind);
  const fmt = (ft: number) => String(Math.round(toDisplay(ft, unit) * 10) / 10);
  const [width, setWidth] = useState(fmt(spot.w));
  const [depth, setDepth] = useState(fmt(spot.h));
  const [height, setHeight] = useState(fmt(spot.heightFt ?? defaultWallHeightFt(spot)));
  const areaFt2 = spot.w * spot.h;
  const areaText = unit === "ft" ? `${Math.round(areaFt2)} sq ft` : `${Math.round(areaFt2 / 10.7639)} sq m`;

  function commit() {
    const minFt = building ? 4 : 1;
    const wFt = fromDisplay(Number(width), unit);
    const hFt = fromDisplay(Number(depth), unit);
    const maxW = Math.max(minFt, lotW - spot.x);
    const maxH = Math.max(minFt, lotD - spot.y);
    const patch: Partial<Spot> = {};
    if (Number.isFinite(wFt)) patch.w = snapHalf(Math.min(maxW, Math.max(minFt, wFt)));
    if (Number.isFinite(hFt)) patch.h = snapHalf(Math.min(maxH, Math.max(minFt, hFt)));
    if (building) {
      const wallFt = fromDisplay(Number(height), unit);
      if (Number.isFinite(wallFt)) patch.heightFt = snapHalf(Math.min(40, Math.max(6, wallFt)));
    }
    if (patch.w != null) setWidth(fmt(patch.w));
    if (patch.h != null) setDepth(fmt(patch.h));
    if (patch.heightFt != null) setHeight(fmt(patch.heightFt));
    if (Object.keys(patch).length) onApply(patch);
  }

  const fieldClass = "mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 tabular-nums outline-none focus:border-moss";
  return (
    <div className="pt-3">
      <div className={building ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
        <label className="text-sm">
          Width ({unit})
          <input
            inputMode="decimal"
            aria-label="Width"
            value={width}
            onChange={(event) => setWidth(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className={fieldClass}
          />
        </label>
        <label className="text-sm">
          Depth ({unit})
          <input
            inputMode="decimal"
            aria-label="Depth"
            value={depth}
            onChange={(event) => setDepth(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className={fieldClass}
          />
        </label>
        {building && (
          <label className="text-sm">
            Wall height ({unit})
            <input
              inputMode="decimal"
              aria-label="Wall height"
              value={height}
              onChange={(event) => setHeight(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className={fieldClass}
            />
          </label>
        )}
      </div>
      <p className="pt-1 text-xs text-muted tabular-nums">
        Area {areaText}. You can still drag to fine-tune.
      </p>
    </div>
  );
}

export function Badge({ verdict }: { verdict: Verdict }) {
  const label = verdict === "yes" ? "Yes" : verdict === "no" ? "No" : "Marginal";
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-md px-2 text-xs font-medium",
        verdict === "yes" && "bg-moss text-paper",
        verdict === "no" && "bg-clay text-paper",
        verdict === "marginal" && "border border-ink text-ink",
      )}
    >
      {label}
    </span>
  );
}

function sunWord(sun: Sun) {
  if (sun === "full") return "full sun";
  if (sun === "part") return "part shade";
  return "shade";
}

function titleCaseWords(value: string) {
  return value.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function seasonList(seasons: string[]) {
  return seasons.map((season) => season[0].toUpperCase() + season.slice(1)).join(", ");
}

function toxicityLine(toxicity: NonNullable<Plant["toxicity"]>) {
  const groups = [
    ["people", toxicity.humans],
    ["dogs", toxicity.dogs],
    ["cats", toxicity.cats],
  ]
    .filter(([, value]) => value === "toxic")
    .map(([label]) => label);
  return groups.length ? `Toxic to ${groups.join(", ")}.` : "The source lists no toxic group.";
}

function regionalLine(item: NonNullable<Plant["regional"]>[number]) {
  const bits = [titleCaseWords(item.region)];
  if (item.nativeStatus === "native") bits.push("native");
  if (item.nativeStatus === "non-native") bits.push("not native");
  if (item.invasiveStatus === "invasive") bits.push("invasive");
  if (item.invasiveStatus === "not-invasive") bits.push("not invasive");
  const head = bits[0] + (bits.length > 1 ? `: ${bits.slice(1).join(", ")}` : "");
  return item.warning ? `${head} - ${item.warning}` : head;
}

function PlantCare({ plant }: { plant: Plant }) {
  const rows: [string, string][] = [];
  if (plant.leafHabit) rows.push(["Leaves", plant.leafHabit]);
  if (plant.bloomSeason?.length) rows.push(["Blooms", seasonList(plant.bloomSeason)]);
  if (plant.growthRate) rows.push(["Growth", plant.growthRate]);
  if (plant.droughtTolerance) rows.push(["Drought", plant.droughtTolerance]);
  if (plant.spacingFt != null) rows.push(["Spacing", `${plant.spacingFt} ft`]);
  if (plant.pollinatorValue) rows.push(["For bees", plant.pollinatorValue]);
  if (plant.wildlifeValue) rows.push(["For wildlife", plant.wildlifeValue]);
  if (plant.maintenance) rows.push(["Care", plant.maintenance]);
  if (plant.pruning) rows.push(["Pruning", plant.pruning]);
  if (rows.length === 0) return null;
  return (
    <div className="rounded-lg bg-paper-deep/60 p-3">
      <p className="text-xs tracking-wide text-muted uppercase">More about it</p>
      <dl className="pt-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-0.5">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
