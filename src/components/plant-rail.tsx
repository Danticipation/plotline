import { useMemo, useState, type PointerEvent } from "react";
import { climateVerdict } from "@/lib/advice";
import { cn } from "@/lib/cn";
import { formatFt } from "@/lib/format";
import { FILTERS, PLANTS } from "@/lib/plants";
import { plantArchetype } from "@/lib/plant-archetypes";
import { PlantMark } from "@/components/plant-mark";
import { usePlot } from "@/lib/store";
import type { PlantKind, Verdict } from "@/lib/types";

export function PlantRail({
  lifting,
  onPlantPointerDown,
  mobileOpen = true,
  onClose,
}: {
  lifting: boolean;
  onPlantPointerDown: (event: PointerEvent<HTMLButtonElement>, plantId: string) => void;
  mobileOpen?: boolean;
  onClose?: () => void;
}) {
  const lot = usePlot((state) => state.lot);
  const unit = usePlot((state) => state.unit);
  const [filter, setFilter] = useState<"all" | PlantKind>("all");
  const [query, setQuery] = useState("");
  const [fitsOnly, setFitsOnly] = useState(true);
  const [droughtOnly, setDroughtOnly] = useState(false);
  const [nativeOnly, setNativeOnly] = useState(false);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLANTS.map((plant) => ({ plant, verdict: climateVerdict(plant, lot) }))
      .filter((row) => (filter === "all" ? true : row.plant.kind === filter))
      .filter((row) => (q ? `${row.plant.name} ${row.plant.latin}`.toLowerCase().includes(q) : true))
      .filter((row) => (fitsOnly ? row.verdict !== "no" : true))
      .filter((row) => (droughtOnly ? row.plant.droughtTolerance === "high" : true))
      .filter((row) => (nativeOnly ? (row.plant.regional ?? []).some((item) => item.nativeStatus === "native") : true))
      .sort((a, b) => verdictRank(a.verdict) - verdictRank(b.verdict) || a.plant.name.localeCompare(b.plant.name));
  }, [filter, query, fitsOnly, droughtOnly, nativeOnly, lot]);

  return (
    <aside
      data-plant-rail
      data-pullout={lifting ? "" : undefined}
      className={cn(
        "flex min-h-0 shrink-0 flex-col border-line bg-paper",
        "max-md:order-2 max-md:border-t md:order-1 md:w-72 md:border-r",
        mobileOpen
          ? "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:h-[58dvh] max-md:rounded-t-xl max-md:border-t max-md:shadow-card"
          : "max-md:hidden",
        lifting && "bg-paper-deep",
      )}
    >
      <div className="flex items-center gap-2 px-3 pt-3">
        <h2 className="font-display text-xl leading-none tracking-tight">{lifting ? "Pull out" : "Plants"}</h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="ml-auto h-10 rounded-md border border-line px-3 text-sm md:hidden"
          >
            Done
          </button>
        )}
        <button
          type="button"
          aria-pressed={fitsOnly}
          onClick={() => setFitsOnly((value) => !value)}
          className={cn(
            "h-10 rounded-md px-3 text-sm transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96]",
            onClose ? "max-md:ml-0" : "ml-auto",
            "md:ml-auto",
            fitsOnly ? "bg-moss text-paper" : "border border-line text-ink hover:border-ink",
          )}
        >
          Fits here
        </button>
      </div>
      <p className="px-3 pt-1 text-xs text-muted">
        {lifting ? "Release over this list to pull the plant out." : "Tap to drop one in a bed, or drag it to a spot."}
      </p>
      <div className="flex items-center gap-2 overflow-x-auto px-3 py-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search"
          aria-label="Search plants"
          className="h-10 w-28 shrink-0 rounded-md border border-line bg-paper px-3 text-sm text-ink outline-none transition-[border-color] duration-150 focus:border-moss"
        />
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
            className={cn(
              "h-10 shrink-0 rounded-md px-3 text-sm transition-[background-color,color] duration-150 ease-out",
              filter === item.id ? "bg-ink text-paper" : "text-muted hover:text-ink",
            )}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={droughtOnly}
          onClick={() => setDroughtOnly((value) => !value)}
          className={cn(
            "h-10 shrink-0 rounded-md border px-3 text-sm transition-[background-color,color] duration-150 ease-out",
            droughtOnly ? "border-moss bg-moss text-paper" : "border-line text-muted hover:text-ink",
          )}
        >
          Drought ok
        </button>
        <button
          type="button"
          aria-pressed={nativeOnly}
          onClick={() => setNativeOnly((value) => !value)}
          className={cn(
            "h-10 shrink-0 rounded-md border px-3 text-sm transition-[background-color,color] duration-150 ease-out",
            nativeOnly ? "border-moss bg-moss text-paper" : "border-line text-muted hover:text-ink",
          )}
        >
          Native
        </button>
      </div>
      <div className="flex min-h-0 gap-2 overflow-auto px-3 pb-3 max-md:h-32 md:flex-1 md:flex-col">
        {rows.length === 0 && (
          <p className="px-1 text-sm text-muted">
            Nothing in this climate under that filter.{" "}
            <button type="button" className="underline" onClick={() => setFitsOnly(false)}>
              Show plants that do not belong
            </button>
          </p>
        )}
        {rows.map(({ plant, verdict }) => (
          <button
            key={plant.id}
            type="button"
            onPointerDown={(event) => onPlantPointerDown(event, plant.id)}
            className="flex w-40 shrink-0 items-center gap-2 rounded-lg border border-line bg-paper p-2 text-left shadow-card transition-[box-shadow,border-color,transform] duration-150 ease-out hover:border-ink/40 hover:shadow-card-hover active:scale-[0.99] md:w-auto"
          >
            <PlantMark kind={plant.kind} archetype={plantArchetype(plant)} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{plant.name}</span>
              <span className="block text-xs text-muted tabular-nums">
                {formatFt(plant.heightFt, unit, plant.heightFt < 1 ? 1 : 0)} × {formatFt(plant.spreadFt, unit, plant.spreadFt < 1 ? 1 : 0)}
              </span>
              <VerdictWord verdict={verdict} />
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}

function verdictRank(verdict: Verdict) {
  if (verdict === "yes") return 0;
  if (verdict === "marginal") return 1;
  return 2;
}

function VerdictWord({ verdict }: { verdict: Verdict }) {
  if (verdict === "yes") return <span className="text-xs text-moss">Yes for this climate</span>;
  if (verdict === "marginal") return <span className="text-xs text-clay">Marginal here</span>;
  return <span className="text-xs text-clay">No for this climate</span>;
}
