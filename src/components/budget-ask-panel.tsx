import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { estimateLotBudget, formatUsdBand } from "@/lib/budget";
import { getBudgetAskQuota } from "@/lib/budget-ask-quota.functions";
import { suggestWithinBudget, type BudgetAskMove } from "@/lib/budget-advise.functions";
import { SignedIn, SignedOut } from "@/lib/auth/gates";
import { getPlace } from "@/lib/climate";
import { usePlot } from "@/lib/store";
import { Button } from "@/components/ui/button";

export function BudgetAskPanel({ onClose }: { onClose: () => void }) {
  const lot = usePlot((state) => state.lot);
  const addPlacements = usePlot((state) => state.addPlacements);
  const place = getPlace(lot.placeId);
  const estimate = estimateLotBudget(lot, { includeInstall: lot.budgetIncludesInstall });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [moves, setMoves] = useState<BudgetAskMove[]>([]);
  const [placed, setPlaced] = useState(false);
  const [quota, setQuota] = useState<{ limit: number; remaining: number } | null>(null);
  const [estimateBand, setEstimateBand] = useState("");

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
          budgetIncludesInstall: lot.budgetIncludesInstall,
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
    addPlacements(moves.map((move) => ({ plantId: move.plantId, x: move.xFt, y: move.yFt })));
    setPlaced(true);
  }

  const hasBudget = lot.budgetTotalUsd != null && lot.budgetTotalUsd > 0;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="budget-ask-title">
      <div className="max-h-5/6 w-full overflow-y-auto border border-line bg-paper p-5 sm:max-w-lg sm:rounded-lg">
        <div className="flex items-start gap-3">
          <h2 id="budget-ask-title" className="font-display text-3xl leading-none">
            Suggest within budget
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
          <Button variant="primary" className="mt-4" onClick={ask} disabled={loading || (quota != null && quota.remaining <= 0)}>
            {loading ? "Checking prices…" : summary ? "Suggest again" : "Suggest within budget"}
          </Button>
        </SignedIn>
        {error && <p className="pt-3 text-sm text-clay">{error}</p>}
        {summary && (
          <div className="pt-4">
            {estimateBand && <p className="text-xs text-muted">Suggested add-ons band: {estimateBand}</p>}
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
                {placed ? "Placed on the lot" : "Drop these on the lot"}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}