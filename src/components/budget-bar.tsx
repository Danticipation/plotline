import { estimateLotBudget, formatUsdBand } from "@/lib/budget";
import { usePlot } from "@/lib/store";

export function BudgetBar({ compact = false }: { compact?: boolean }) {
  const lot = usePlot((state) => state.lot);
  const flags = { includeInstall: lot.budgetIncludesInstall };
  const estimate = estimateLotBudget(lot, flags);
  const hasBudget = lot.budgetTotalUsd != null && lot.budgetTotalUsd > 0;

  const status =
    !hasBudget
      ? "Set a budget in Lot settings to see what is left."
      : estimate.overBudget
        ? `About ${formatUsdBand(estimate.totalLow, estimate.totalHigh)} — over your ${formatUsdBand(lot.budgetTotalUsd!, lot.budgetTotalUsd!)} cap.`
        : estimate.remainingLow != null && estimate.remainingHigh != null
          ? estimate.remainingLow < 0
            ? `Tight: only ${formatUsdBand(Math.max(0, estimate.remainingLow), Math.max(0, estimate.remainingHigh))} headroom at the low end.`
            : `${formatUsdBand(estimate.remainingLow, estimate.remainingHigh)} still available (rough band).`
          : "";

  if (compact) {
    return (
      <div className="border-t border-line bg-paper px-3 py-2">
        <p className="text-xs font-medium tracking-wide text-muted uppercase">Budget (estimate)</p>
        <p className="text-sm tabular-nums">
          Plants {formatUsdBand(estimate.plantsLow, estimate.plantsHigh)} · Hardscape{" "}
          {formatUsdBand(estimate.hardscapeLow, estimate.hardscapeHigh)}
        </p>
        <p className="text-sm font-medium tabular-nums">
          Total {formatUsdBand(estimate.totalLow, estimate.totalHigh)}
          {hasBudget && ` / ${formatUsdBand(lot.budgetTotalUsd!, lot.budgetTotalUsd!)}`}
        </p>
        {status && <p className="pt-0.5 text-xs text-muted">{status}</p>}
      </div>
    );
  }

  return (
    <section className="rounded-md border border-line p-3">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">Budget estimate</p>
      <p className="pt-1 text-xs text-muted">
        Typical US material{lot.budgetIncludesInstall ? " + install" : ""} bands — not a quote.
      </p>
      <dl className="mt-2 space-y-1 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Planted</dt>
          <dd className="text-right tabular-nums">{formatUsdBand(estimate.plantsLow, estimate.plantsHigh)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Hardscape</dt>
          <dd className="text-right tabular-nums">{formatUsdBand(estimate.hardscapeLow, estimate.hardscapeHigh)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-t border-line pt-2 font-medium">
          <dt>On the plan</dt>
          <dd className="text-right tabular-nums">{formatUsdBand(estimate.totalLow, estimate.totalHigh)}</dd>
        </div>
        {hasBudget && (
          <div className="flex justify-between gap-2">
            <dt className="text-muted">Your budget</dt>
            <dd className="text-right tabular-nums">{formatUsdBand(lot.budgetTotalUsd!, lot.budgetTotalUsd!)}</dd>
          </div>
        )}
      </dl>
      {status && <p className={`pt-2 text-sm ${estimate.overBudget ? "text-clay" : "text-muted"}`}>{status}</p>}
    </section>
  );
}