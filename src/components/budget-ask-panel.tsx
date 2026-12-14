import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { lotReview } from "@/lib/advice";
import { estimateLotBudget, formatUsdBand } from "@/lib/budget";
import { getBudgetAskQuota } from "@/lib/budget-ask-quota.functions";
import { suggestWithinBudget, type BudgetAskMove, type DesignBrief } from "@/lib/budget-advise.functions";

const DESIGN_STYLES = ["cottage", "modern", "native", "formal", "tropical", "desert", "naturalistic"] as const;
const DESIGN_PRIORITIES = [
  "shade",
  "privacy",
  "pollinators",
  "low-water",
  "low-maintenance",
  "edible",
  "color",
  "fall-interest",
  "kids-pets",
] as const;
const DESIGN_MAINTENANCE = ["low", "medium", "high"] as const;
import { SignedIn, SignedOut } from "@/lib/auth/gates";
import { getPlace } from "@/lib/climate";
import { usePlot } from "@/lib/store";
import { Button } from "@/components/ui/button";

export function BudgetAskPanel({ onClose }: { onClose: () => void }) {
  const lot = usePlot((state) => state.lot);
  const addPlacements = usePlot((state) => state.addPlacements);
  const removePlant = usePlot((state) => state.removePlant);
  const review = lotReview(lot);
  const place = getPlace(lot.placeId);
  const estimate = estimateLotBudget(lot, { includeInstall: lot.budgetIncludesInstall });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [moves, setMoves] = useState<BudgetAskMove[]>([]);
  const [placed, setPlaced] = useState(false);
  const [quota, setQuota] = useState<{ limit: number; remaining: number } | null>(null);
  const [estimateBand, setEstimateBand] = useState("");
  const [style, setStyle] = useState<DesignBrief["style"]>("cottage");
  const [maintenance, setMaintenance] = useState<DesignBrief["maintenance"]>("medium");
  const [priorities, setPriorities] = useState<Array<DesignBrief["priorities"][number]>>([]);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    void getBudgetAskQuota()
      .then((value) => setQuota({ limit: value.limit, remaining: value.remaining }))
      .catch(() => setQuota(null));
  }, []);

  async function ask() {
    setLoading(true);
    setError("");
    try {
      const result = await suggestWithinBudget({
        data: {
          placeId: lot.placeId,
          zoneOverride: lot.zoneOverride,
          soil: lot.soil,
          name: lot.name,
          widthFt: lot.widthFt,
          depthFt: lot.depthFt,
          spots: lot.spots.map(({ name, kind, x, y, w, h, sun }) => ({ name, kind, x, y, w, h, sun })),
          placed: lot.placed.map(({ plantId, x, y }) => ({ plantId, x, y })),
          budgetTotalUsd: lot.budgetTotalUsd,
          budgetPlantsUsd: lot.budgetPlantsUsd ?? null,
          budgetHardscapeUsd: lot.budgetHardscapeUsd ?? null,
          budgetIncludesInstall: lot.budgetIncludesInstall,
          design: { style, priorities: priorities.slice(0, 5), maintenance, notes: notes.trim() },
        },
      });
      if (!result.ok) {
        setError(result.error);
        setSummary("");
        setMoves([]);
        setEstimateBand("");
      } else {
        setSummary(result.summary);
        setMoves(result.moves);
        setEstimateBand(result.estimateBand);
        setPlaced(false);
        if (quota) {
          setQuota({ limit: quota.limit, remaining: Math.max(0, quota.remaining - 1) });
        }
      }
    } catch {
      setError("The assistant did not answer. The budget bar still shows your deterministic total.");
    } finally {
      setLoading(false);
    }
  }

  function dropAll() {
    for (const row of review.nos) removePlant(row.placed.id);
    addPlacements(moves.map((move) => ({ plantId: move.plantId, x: move.xFt, y: move.yFt })));
    setPlaced(true);
  }

  const hasBudget = lot.budgetTotalUsd != null && lot.budgetTotalUsd > 0;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="budget-ask-title">
      <div className="max-h-5/6 w-full overflow-y-auto border border-line bg-paper p-5 sm:max-w-lg sm:rounded-lg">
        <div className="flex items-start gap-3">
          <h2 id="budget-ask-title" className="font-display text-3xl leading-none">
            Design within budget
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="ml-auto inline-flex size-11 items-center justify-center rounded-md border border-line">
            <X className="size-4" />
          </button>
        </div>
        <p className="pt-3 text-sm leading-relaxed text-muted">
          {place?.name}, zone {lot.zoneOverride || place?.zone}. This is separate from layout Ask — it uses your budget bar and economics, not instant verdicts alone.
        </p>
        <p className="pt-2 text-sm tabular-nums">
          On the plan now: {formatUsdBand(estimate.totalLow, estimate.totalHigh)}
          {hasBudget ? ` · Budget ${formatUsdBand(lot.budgetTotalUsd!, lot.budgetTotalUsd!)}` : " · Set a budget in Lot settings for a cap."}
          {lot.budgetPlantsUsd != null && lot.budgetPlantsUsd > 0
            ? ` · Landscape cap ${formatUsdBand(lot.budgetPlantsUsd, lot.budgetPlantsUsd)}`
            : ""}
          {lot.budgetHardscapeUsd != null && lot.budgetHardscapeUsd > 0
            ? ` · Hardscape cap ${formatUsdBand(lot.budgetHardscapeUsd, lot.budgetHardscapeUsd)}`
            : ""}
        </p>
        <SignedIn>
          {quota != null && (
            <p className="pt-2 text-xs text-muted">
              {quota.remaining} of {quota.limit} budget suggestions left today.
            </p>
          )}
        </SignedIn>
        <SignedOut>
          <p className="pt-2 text-sm text-muted">
            <Link to="/login" className="underline-offset-4 hover:underline">
              Sign in
            </Link>{" "}
            to request budget suggestions.
          </p>
        </SignedOut>
        <SignedIn>
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <p className="text-sm font-medium">Tell the designer what you want</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">
                Style
                <select
                  value={style}
                  onChange={(event) => setStyle(event.target.value as DesignBrief["style"])}
                  className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss"
                >
                  {DESIGN_STYLES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Maintenance
                <select
                  value={maintenance}
                  onChange={(event) => setMaintenance(event.target.value as DesignBrief["maintenance"])}
                  className="mt-1 h-11 w-full rounded-md border border-line bg-paper px-3 outline-none focus:border-moss"
                >
                  {DESIGN_MAINTENANCE.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              <p className="pb-1 text-sm">What matters most (up to 5)</p>
              <div className="flex flex-wrap gap-1">
                {DESIGN_PRIORITIES.map((item) => {
                  const on = priorities.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setPriorities((current) =>
                          on ? current.filter((p) => p !== item) : [...current, item].slice(0, 5),
                        )
                      }
                      className={`inline-flex h-9 items-center rounded-md px-3 text-sm ${on ? "bg-ink text-paper" : "border border-line"}`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="block text-sm">
              Anything else? (optional)
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value.slice(0, 300))}
                rows={2}
                placeholder="e.g. screening from the street, room for grandkids to play, no lawn to mow"
                className="mt-1 w-full rounded-md border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-moss"
              />
            </label>
          </div>
          <Button variant="primary" className="mt-4" onClick={ask} disabled={loading || (quota != null && quota.remaining <= 0)}>
            {loading ? "Designing…" : summary ? "Design again" : "Design my yard"}
          </Button>
        </SignedIn>
        {error && <p className="pt-3 text-sm text-clay">{error}</p>}
        {summary && (
          <div className="pt-4">
            {estimateBand && <p className="text-xs text-muted">Projected total: {estimateBand}</p>}
            <p className="pt-2 text-sm leading-relaxed">{summary}</p>
            {moves.length > 0 && (
              <ul className="pt-3">
                {moves.map((move) => (
                  <li key={`${move.plantId}-${move.xFt}-${move.yFt}`} className="border-t border-line py-3">
                    <p className="text-sm font-medium">{move.name}</p>
                    <p className="text-sm text-muted">{move.note}</p>
                  </li>
                ))}
              </ul>
            )}
            {moves.length > 0 && (
              <Button variant="ink" className="mt-2" onClick={dropAll} disabled={placed}>
                {placed
                  ? "Placed on the lot"
                  : review.nos.length
                    ? `Remove ${review.nos.length} plant${review.nos.length === 1 ? "" : "s"} and drop these`
                    : "Drop these on the lot"}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}