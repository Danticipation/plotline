import type { LotPayload } from "@/lib/lot-schema";
import { usePlot } from "@/lib/store";

export function currentLotPayload(): LotPayload {
  const state = usePlot.getState();
  return {
    configured: state.configured,
    unit: state.unit,
    lot: state.lot,
  };
}