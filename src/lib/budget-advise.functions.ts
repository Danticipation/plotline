import { createServerFn } from "@tanstack/react-start";
import { consumeBudgetAskQuota, releaseBudgetAskQuota } from "@/lib/budget-ask-quota.functions";
import { BUDGET_ASK_GATE_MESSAGE, budgetAskEnabledForUser } from "@/lib/budget-ask-gate";
import { authMiddleware } from "@/lib/auth/middleware";
import { adviseAt, effectiveZone, plantsForPrompt } from "@/lib/advice";
import { estimateLotBudget, formatUsdBand } from "@/lib/budget";
import { placedAfterBudgetTrial, type BudgetTrialChange } from "@/lib/budget-trial";
import { climateLabel, getPlace } from "@/lib/climate";
import { HARDSCAPE_ECONOMICS } from "@/lib/hardscape-economics";
import { getPlant } from "@/lib/plants";
import { getPlantEconomics } from "@/lib/plant-economics";
import {
  isKnownSpotKind,
  normalizeSpotKind,
  type Lot,
  Soil,
  Spot,
  SpotKind,
  Sun,
} from "@/lib/types";

type BudgetAskSpot = {
  name: string;
  kind: SpotKind;
  x: number;
  y: number;
  w: number;
  h: number;
  sun: Sun;
};

type BudgetAskPlaced = { plantId: string; x: number; y: number };

export type BudgetAskInput = {
  placeId: string;
  zoneOverride: string | null;
  soil: Soil;
  name: string;
  widthFt: number;
  depthFt: number;
  spots: BudgetAskSpot[];
  placed: BudgetAskPlaced[];
  budgetTotalUsd: number | null;
  budgetIncludesInstall: boolean;
};

export type BudgetAskMove = {
  plantId: string;
  name: string;
  xFt: number;
  yFt: number;
  note: string;
};

export type BudgetAskResult =
  | { ok: true; summary: string; moves: BudgetAskMove[]; estimateBand: string }
  | { ok: false; error: string };

function isSoil(value: unknown): value is Soil {
  return value === "loam" || value === "clay" || value === "sand" || value === "unknown";
}

function asNum(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error("Bad number");
  }
  return value;
}

function validate(input: unknown): BudgetAskInput {
  if (!input || typeof input !== "object") throw new Error("Bad request");
  const data = input as Record<string, unknown>;
  if (typeof data.placeId !== "string" || !getPlace(data.placeId)) throw new Error("Unknown place");
  if (
    data.zoneOverride != null &&
    (typeof data.zoneOverride !== "string" || data.zoneOverride.length > 4)
  ) {
    throw new Error("Bad zone");
  }
  if (!isSoil(data.soil)) throw new Error("Bad soil");
  if (typeof data.name !== "string" || data.name.length > 80) throw new Error("Bad name");
  const widthFt = asNum(data.widthFt, 8, 500);
  const depthFt = asNum(data.depthFt, 8, 500);
  if (!Array.isArray(data.spots) || data.spots.length > 24) throw new Error("Too many spots");
  if (!Array.isArray(data.placed) || data.placed.length > 60) throw new Error("Too many plants");
  const spots: BudgetAskSpot[] = data.spots.map((spot) => {
    if (!spot || typeof spot !== "object") throw new Error("Bad spot");
    const row = spot as Record<string, unknown>;
    const kind = row.kind;
    if (!isKnownSpotKind(kind)) {
      throw new Error("Bad spot");
    }
    const spotKind = normalizeSpotKind(kind);
    const sun = row.sun;
    if (sun !== "full" && sun !== "part" && sun !== "shade") throw new Error("Bad sun");
    if (typeof row.name !== "string") throw new Error("Bad spot");
    const x = asNum(row.x, -50, 600);
    const y = asNum(row.y, -50, 600);
    const w = asNum(row.w, 0, 600);
    const h = asNum(row.h, 0, 600);
    return { name: row.name.slice(0, 40), kind: spotKind, x, y, w, h, sun };
  });
  const placed: BudgetAskPlaced[] = data.placed.map((plant) => {
    if (!plant || typeof plant !== "object") throw new Error("Bad plant");
    const row = plant as Record<string, unknown>;
    if (typeof row.plantId !== "string" || !getPlant(row.plantId)) throw new Error("Bad plant");
    return { plantId: row.plantId, x: asNum(row.x, -20, 600), y: asNum(row.y, -20, 600) };
  });
  let budgetTotalUsd: number | null = null;
  if (data.budgetTotalUsd != null) {
    if (
      typeof data.budgetTotalUsd !== "number" ||
      !Number.isFinite(data.budgetTotalUsd) ||
      data.budgetTotalUsd < 0
    ) {
      throw new Error("Bad budget");
    }
    budgetTotalUsd = Math.min(50_000_000, data.budgetTotalUsd);
  }
  const budgetIncludesInstall = data.budgetIncludesInstall === true;
  return {
    placeId: data.placeId,
    zoneOverride: typeof data.zoneOverride === "string" ? data.zoneOverride : null,
    soil: data.soil,
    name: data.name,
    widthFt,
    depthFt,
    spots,
    placed,
    budgetTotalUsd,
    budgetIncludesInstall,
  };
}

function asLot(input: BudgetAskInput): Lot {
  const spots: Spot[] = input.spots.map((spot, index) => ({ ...spot, id: `s${index}` }));
  return {
    name: input.name,
    widthFt: input.widthFt,
    depthFt: input.depthFt,
    soil: input.soil,
    placeId: input.placeId,
    zoneOverride: input.zoneOverride,
    spots,
    placed: input.placed.map((plant, index) => ({ ...plant, id: `p${index}` })),
    budgetTotalUsd: input.budgetTotalUsd,
    budgetIncludesInstall: input.budgetIncludesInstall,
  };
}

function textOf(content: unknown) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part)
        return String((part as { text: unknown }).text);
      return "";
    })
    .join("");
}

function parseMoves(raw: string, lot: Lot): { summary: string; moves: BudgetAskMove[] } {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("unreadable");
  const parsed = JSON.parse(body.slice(start, end + 1)) as { summary?: unknown; moves?: unknown };
  const summary = typeof parsed.summary === "string" ? parsed.summary.slice(0, 900) : "";
  const moves: BudgetAskMove[] = [];
  if (Array.isArray(parsed.moves)) {
    for (const move of parsed.moves.slice(0, 6)) {
      if (!move || typeof move !== "object") continue;
      const row = move as Record<string, unknown>;
      const plant = typeof row.plantId === "string" ? getPlant(row.plantId) : null;
      if (!plant || typeof row.xFt !== "number" || typeof row.yFt !== "number") continue;
      const margin = Math.min(plant.spreadFt / 4, 4);
      const x = Math.min(lot.widthFt - 1, Math.max(1, row.xFt));
      const y = Math.min(lot.depthFt - 1, Math.max(1, row.yFt));
      moves.push({
        plantId: plant.id,
        name: plant.name,
        xFt: Math.round(Math.min(lot.widthFt - margin, Math.max(margin, x)) * 2) / 2,
        yFt: Math.round(Math.min(lot.depthFt - margin, Math.max(margin, y)) * 2) / 2,
        note: typeof row.note === "string" ? row.note.slice(0, 180) : "",
      });
    }
  }
  return { summary, moves };
}

function economicsBlurb(lot: Lot): string {
  const flags = { includeInstall: lot.budgetIncludesInstall };
  const estimate = estimateLotBudget(lot, flags);
  const plantBands = plantsForPrompt(lot).map((plant) => {
    const econ = getPlantEconomics(plant.id);
    if (!econ) return "";
    const low = econ.materialLow + (flags.includeInstall ? (econ.installLow ?? 0) : 0);
    const high = econ.materialHigh + (flags.includeInstall ? (econ.installHigh ?? 0) : 0);
    return `${plant.id}|${plant.name}|${low}-${high} USD each`;
  });
  const hardscape = Object.entries(HARDSCAPE_ECONOMICS)
    .map(
      ([kind, row]) =>
        `${kind}|${row.materialLow}-${row.materialHigh} mat + ${row.installLow}-${row.installHigh} install per sqft`,
    )
    .join("\n");
  return `Current plan total (deterministic): ${formatUsdBand(estimate.totalLow, estimate.totalHigh)}
Budget cap: ${lot.budgetTotalUsd ?? "not set"} USD. Install in estimate: ${lot.budgetIncludesInstall ? "yes" : "material only"}.
Plant unit bands:
${plantBands.filter(Boolean).join("\n")}
Hardscape bands (per sqft material, per sqft install):
${hardscape}`;
}

export const suggestWithinBudget = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(validate)
  .handler(async ({ data, context }): Promise<BudgetAskResult> => {
    if (!budgetAskEnabledForUser(context.userId)) {
      return { ok: false, error: BUDGET_ASK_GATE_MESSAGE };
    }

    const quota = await consumeBudgetAskQuota(context.userId);
    if (!quota.ok) return { ok: false, error: quota.error };
    const consumedCount = quota.used;

    async function failAfterConsume(error: string): Promise<BudgetAskResult> {
      await releaseBudgetAskQuota(context.userId, consumedCount);
      return { ok: false, error };
    }

    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return failAfterConsume(
        "Budget suggestions need the assistant, and it is not available right now.",
      );
    }

    const place = getPlace(data.placeId);
    if (!place) return failAfterConsume("Unknown place");
    const lot = asLot(data);
    const zone = effectiveZone(lot);
    const flags = { includeInstall: lot.budgetIncludesInstall };
    const before = estimateLotBudget(lot, flags);
    if (lot.budgetTotalUsd != null && lot.budgetTotalUsd > 0 && before.totalLow > lot.budgetTotalUsd) {
      return failAfterConsume(
        "This lot already exceeds your budget. Raise the cap in Lot settings or remove plants before asking.",
      );
    }

    const spots = lot.spots
      .map(
        (spot) =>
          `${spot.name} ${spot.kind} ${spot.sun} ${Math.round(spot.x)},${Math.round(spot.y)} ${Math.round(spot.w)}x${Math.round(spot.h)}`,
      )
      .join("\n");
    const placed = lot.placed
      .map((plant) => {
        const known = getPlant(plant.plantId);
        const advice = adviseAt(plant.plantId, plant.x, plant.y, lot, plant.id);
        const line = advice?.headline ?? "";
        return `${known?.name ?? plant.plantId} @${Math.round(plant.x)},${Math.round(plant.y)} ${advice?.verdict ?? ""}: ${line.slice(0, 120)}`;
      })
      .join("\n");

    const prompt = `You are Plotline. Propose plants and small layout tweaks that fit the lot AND stay within the user's budget band. Use the economics table; prefer cheaper plants when over budget. Say no to plants that do not belong in this climate.
JSON only, no markdown:
{"summary":"2 to 4 sentences about budget + layout","moves":[{"plantId":"id","xFt":0,"yFt":0,"note":"one sentence including rough cost"}]}
At most 6 moves. plantId must be from the economics list. Respect sun/shade and keep trunks off hardscape.
xFt yFt are feet from the northwest corner.

Lot ${lot.widthFt}x${lot.depthFt}ft. ${place.name}. Zone ${zone}. ${climateLabel(place.climate)}. Soil ${lot.soil}.
${economicsBlurb(lot)}
Spots:
${spots || "(none)"}
Placed:
${placed || "(none)"}`;

    try {
      const response = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(40000),
        body: JSON.stringify({
          model: "grok-4.5",
          temperature: 0.2,
          max_tokens: 900,
          reasoning_effort: "low",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!response.ok) {
        return failAfterConsume(
          `The assistant did not answer (${response.status}). The budget bar on your lot still shows the deterministic total.`,
        );
      }
      const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
      const text = textOf(body.choices?.[0]?.message?.content);
      const parsed = parseMoves(text, lot);
      if (!parsed.summary)
        return failAfterConsume("The suggestion came back empty. Try once more.");

      // Drop-on-the-lot appends these moves. The cap is the whole plan: plants
      // already placed, plus the suggestion, plus hardscape.
      const trialChanges: BudgetTrialChange[] = parsed.moves.map((move) => ({
        op: "add",
        plantId: move.plantId,
        x: move.xFt,
        y: move.yFt,
      }));
      const trialLot: Lot = {
        ...lot,
        placed: placedAfterBudgetTrial(lot.placed, trialChanges),
      };
      const after = estimateLotBudget(trialLot, flags);
      if (
        lot.budgetTotalUsd != null &&
        lot.budgetTotalUsd > 0 &&
        after.totalLow > lot.budgetTotalUsd
      ) {
        // Model already ran. Keep the quota unit; do not refund a finished call
        // because the caller's cap was too small for the suggestion.
        return {
          ok: false,
          error:
            "The suggestion exceeded your budget after checking prices. Narrow the ask or raise the budget in Lot settings.",
        };
      }

      return {
        ok: true,
        summary: parsed.summary,
        moves: parsed.moves,
        estimateBand: formatUsdBand(
          before.totalLow + (after.totalLow - before.totalLow),
          before.totalHigh + (after.totalHigh - before.totalHigh),
        ),
      };
    } catch (error) {
      console.error("plotline budget ask failed", error);
      if (error instanceof Error && error.name === "TimeoutError") {
        return failAfterConsume(
          "The suggestion took too long. The budget bar still shows your deterministic total.",
        );
      }
      return failAfterConsume(
        "The assistant did not answer. The budget bar still shows your deterministic total.",
      );
    }
  });
