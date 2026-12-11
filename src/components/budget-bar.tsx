import { estimateLotBudget, formatUsdBand } from "@/lib/budget";
import { cn } from "@/lib/cn";
import { usePlot } from "@/lib/store";

function SpendMeter({
  hasBudget,
  overBudget,
  spentMid,
  cap,
}: {
  hasBudget: boolean;
  overBudget: boolean;
  spentMid: number;
  cap: number;
}) {
  if (!hasBudget || cap <= 0) return null;
  const pct = Math.min(100, Math.max(2, (spentMid / cap) * 100));
  return (
    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-deep">
      <div
        className={cn("h-full rounded-full transition-[width,background-color] duration-300 ease-out", overBudget ? "bg-clay" : "bg-moss")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function BudgetBar({ compact = false }: { compact?: boolean }) {
  const lot = usePlot((state) => state.lot);
  const flags = { includeInstall: lot.budgetIncludesInstall };
  const estimate = estimateLotBudget(lot, flags);
  const hasBudget = lot.budgetTotalUsd != null && lot.budgetTotalUsd > 0;
  const spentMid = (estimate.totalLow + estimate.totalHigh) / 2;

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
        <SpendMeter hasBudget={hasBudget} overBudget={estimate.overBudget} spentMid={spentMid} cap={lot.budgetTotalUsd ?? 0} />
        {status && <p className="pt-0.5 text-xs text-muted">{status}</p>}
      </div>
    );
  }

  return (
    <section className="rounded-lg border border-line p-3 shadow-card">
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
      <SpendMeter hasBudget={hasBudget} overBudget={estimate.overBudget} spentMid={spentMid} cap={lot.budgetTotalUsd ?? 0} />
      {status && <p className={`pt-2 text-sm ${estimate.overBudget ? "text-clay" : "text-muted"}`}>{status}</p>}
    </section>
  );
}