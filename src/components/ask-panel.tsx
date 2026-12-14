import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { lotReview } from "@/lib/advice";
import { getAskQuota } from "@/lib/ask-quota.functions";
import { askPlotline, type AskMove } from "@/lib/advise.functions";
import { SignedIn, SignedOut } from "@/lib/auth/gates";
import { getPlace } from "@/lib/climate";
import { usePlot } from "@/lib/store";
import { Badge } from "@/components/inspector";
import { Button } from "@/components/ui/button";

export function AskPanel({ onClose, onDesign }: { onClose: () => void; onDesign?: () => void }) {
  const lot = usePlot((state) => state.lot);
  const addPlacements = usePlot((state) => state.addPlacements);
  const removePlant = usePlot((state) => state.removePlant);
  const place = getPlace(lot.placeId);
  const review = lotReview(lot);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [moves, setMoves] = useState<AskMove[]>([]);
  const [placed, setPlaced] = useState(false);
  const [quota, setQuota] = useState<{ limit: number; remaining: number } | null>(null);

  useEffect(() => {
    void getAskQuota()
      .then((value) => setQuota({ limit: value.limit, remaining: value.remaining }))
      .catch(() => setQuota(null));
  }, []);

  async function ask() {
    setLoading(true);
    setError("");
    try {
      const result = await askPlotline({
        data: {
          placeId: lot.placeId,
          zoneOverride: lot.zoneOverride,
          soil: lot.soil,
          name: lot.name,
          widthFt: lot.widthFt,
          depthFt: lot.depthFt,
          spots: lot.spots.map(({ name, kind, x, y, w, h, sun }) => ({ name, kind, x, y, w, h, sun })),
          placed: lot.placed.map(({ plantId, x, y }) => ({ plantId, x, y })),
        },
      });
      if (!result.ok) {
        setError(result.error);
        setSummary("");
        setMoves([]);
      } else {
        setSummary(result.summary);
        setMoves(result.moves);
        setPlaced(false);
        if (quota) {
          setQuota({ limit: quota.limit, remaining: Math.max(0, quota.remaining - 1) });
        }
      }
    } catch {
      setError("The assistant did not answer. The yes or no on each plant still stands.");
    } finally {
      setLoading(false);
    }
  }

  function dropAll() {
    for (const row of review.nos) removePlant(row.placed.id);
    addPlacements(moves.map((move) => ({ plantId: move.plantId, x: move.xFt, y: move.yFt })));
    setPlaced(true);
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="ask-title">
      <div className="max-h-5/6 w-full overflow-y-auto border border-line bg-paper p-5 shadow-card sm:max-w-lg sm:rounded-xl sm:p-6">
        <div className="flex items-start gap-3">
          <h2 id="ask-title" className="font-display text-3xl leading-none tracking-tight">Ask Plotline</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="ml-auto inline-flex size-11 items-center justify-center rounded-md border border-line transition-[border-color,transform] duration-150 ease-out hover:border-ink active:scale-[0.96]">
            <X className="size-4" />
          </button>
        </div>
        <p className="pt-3 text-sm leading-relaxed text-muted">
          {place?.name}, zone {lot.zoneOverride || place?.zone}. The yes or no under each plant is instant. This asks once for a layout, in writing.
        </p>
        <SignedIn>
          {quota != null && (
            <p className="pt-2 text-xs text-muted">
              {quota.remaining} of {quota.limit} Ask requests left today.
            </p>
          )}
        </SignedIn>
        <SignedOut>
          <p className="pt-2 text-sm text-muted">
            <Link to="/login" className="underline-offset-4 hover:underline">
              Sign in
            </Link>{" "}
            to use Ask and sync your lots.
          </p>
        </SignedOut>
        <p className="pt-3 text-sm leading-relaxed">
          {lot.placed.length === 0
            ? "The lot is empty. A layout can start it."
            : review.nos.length
              ? `${review.nos.length} already planted should come out.`
              : "Nothing planted is a hard no."}
        </p>
        <ul className="pt-2">
          {review.nos.slice(0, 4).map((row) => (
            <li key={row.placed.id} className="flex items-center gap-2 py-1">
              <Badge verdict="no" />
              <span className="text-sm">{row.plant.name}</span>
            </li>
          ))}
        </ul>
        <SignedIn>
          <Button variant="primary" className="mt-4" onClick={ask} disabled={loading || (quota != null && quota.remaining <= 0)}>
            {loading ? "Reading the lot…" : summary ? "Ask again" : "Ask for a layout"}
          </Button>
          {onDesign && (
            <div className="mt-3 border-t border-line pt-3">
              <p className="text-sm text-muted">
                Want the assistant to design the whole yard? Answer a short questionnaire about your style,
                priorities, and budget.
              </p>
              <Button variant="ghost" className="mt-2 w-full" onClick={onDesign}>
                Design my whole yard
              </Button>
            </div>
          )}
        </SignedIn>
        {error && <p className="pt-3 text-sm text-clay">{error}</p>}
        {summary && (
          <div className="pt-4">
            <p className="text-sm leading-relaxed">{summary}</p>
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
