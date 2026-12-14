import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { consumeBudgetAskQuota, releaseBudgetAskQuota } from "@/lib/budget-ask-quota.functions";
import { BUDGET_ASK_GATE_MESSAGE } from "@/lib/budget-ask-gate";
import { budgetAskEnabledFromSettings, getAssistantConfig } from "@/lib/assistant-key.server";

const budgetAskEnabled = createServerOnlyFn(() => budgetAskEnabledFromSettings());
import { authMiddleware } from "@/lib/auth/middleware";
import { adviseAt, effectiveZone, plantsForPrompt } from "@/lib/advice";
import { estimateLotBudget, formatUsdBand } from "@/lib/budget";
import { placedAfterBudgetTrial, type BudgetTrialChange } from "@/lib/budget-trial";
import { climateLabel, getPlace } from "@/lib/climate";
import { HARDSCAPE_ECONOMICS } from "@/lib/hardscape-economics";
import { PLANTS, getPlant, type Plant } from "@/lib/plants";

const plantsByName = new Map(PLANTS.map((plant) => [plant.name.toLowerCase(), plant]));

function resolveMovePlant(row: Record<string, unknown>): Plant | null {
  if (typeof row.plantid === "string") {
    const byId = getPlant(row.plantid);
    if (byId) return byId;
  }
  const name = typeof row.name === "string" ? row.name : typeof row.plant === "string" ? row.plant : null;
  if (name) return plantsByName.get(name.trim().toLowerCase()) ?? null;
  return null;
}

function lowerKeys(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) out[key.toLowerCase()] = value;
  return out;
}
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

export const DESIGN_STYLES = ["cottage", "modern", "native", "formal", "tropical", "desert", "naturalistic"] as const;
export const DESIGN_PRIORITIES = [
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
export const DESIGN_MAINTENANCE = ["low", "medium", "high"] as const;

export type DesignBrief = {
  style: (typeof DESIGN_STYLES)[number];
  priorities: Array<(typeof DESIGN_PRIORITIES)[number]>;
  maintenance: (typeof DESIGN_MAINTENANCE)[number];
  notes: string;
};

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
  budgetPlantsUsd?: number | null;
  budgetHardscapeUsd?: number | null;
  budgetIncludesInstall: boolean;
  design?: DesignBrief;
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
  const parseSplitBudget = (value: unknown): number | null => {
    if (value == null) return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error("Bad budget");
    return Math.min(50_000_000, value);
  };
  const budgetPlantsUsd = parseSplitBudget(data.budgetPlantsUsd);
  const budgetHardscapeUsd = parseSplitBudget(data.budgetHardscapeUsd);
  const budgetIncludesInstall = data.budgetIncludesInstall === true;
  let design: DesignBrief | undefined;
  if (data.design != null) {
    if (typeof data.design !== "object") throw new Error("Bad design brief");
    const brief = data.design as Record<string, unknown>;
    const style = brief.style;
    const maintenance = brief.maintenance;
    if (!(DESIGN_STYLES as readonly unknown[]).includes(style)) throw new Error("Bad style");
    if (!(DESIGN_MAINTENANCE as readonly unknown[]).includes(maintenance)) throw new Error("Bad maintenance");
    if (!Array.isArray(brief.priorities) || brief.priorities.length > 5) throw new Error("Bad priorities");
    const priorities = brief.priorities.filter((item): item is (typeof DESIGN_PRIORITIES)[number] =>
      (DESIGN_PRIORITIES as readonly unknown[]).includes(item),
    );
    if (priorities.length !== brief.priorities.length) throw new Error("Bad priorities");
    if (typeof brief.notes !== "string" || brief.notes.length > 300) throw new Error("Bad notes");
    design = {
      style: style as DesignBrief["style"],
      priorities,
      maintenance: maintenance as DesignBrief["maintenance"],
      notes: brief.notes.trim(),
    };
  }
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
    budgetPlantsUsd,
    budgetHardscapeUsd,
    budgetIncludesInstall,
    design,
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
    budgetPlantsUsd: input.budgetPlantsUsd ?? null,
    budgetHardscapeUsd: input.budgetHardscapeUsd ?? null,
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

function salvageMovesJson(body: string): { summary?: unknown; moves?: unknown } {
  const summaryMatch = body.match(/"summary"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const moves: Array<Record<string, unknown>> = [];
  const keyRe = /"(plantId|name|plant)"\s*:\s*"([^"]+)"/gi;
  for (const match of body.matchAll(keyRe)) {
    const window = body.slice(match.index, match.index + 300);
    const xMatch = window.match(/"(?:xFt|xft|x)"\s*:\s*(-?\d+(?:\.\d+)?)/i);
    const yMatch = window.match(/"(?:yFt|yft|y)"\s*:\s*(-?\d+(?:\.\d+)?)/i);
    if (!xMatch || !yMatch) continue;
    const noteMatch = window.match(/"note"\s*:\s*"((?:[^"\\]|\\.)*)"/i);
    const key = match[1].toLowerCase() === "plantid" ? "plantId" : match[1].toLowerCase();
    moves.push({
      [key]: match[2],
      xFt: Number(xMatch[1]),
      yFt: Number(yMatch[1]),
      note: noteMatch ? noteMatch[1] : "",
    });
  }
  return { summary: summaryMatch ? summaryMatch[1] : undefined, moves };
}

function parseMoves(raw: string, lot: Lot): { summary: string; moves: BudgetAskMove[] } {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("unreadable");
  let parsed: { summary?: unknown; moves?: unknown };
  try {
    parsed = JSON.parse(body.slice(start, end + 1)) as { summary?: unknown; moves?: unknown };
  } catch {
    parsed = salvageMovesJson(body);
  }
  const summary = typeof parsed.summary === "string" ? parsed.summary.slice(0, 900) : "";
  const moves: BudgetAskMove[] = [];
  if (Array.isArray(parsed.moves)) {
    for (const move of parsed.moves.slice(0, 6)) {
      if (!move || typeof move !== "object") continue;
      const row = lowerKeys(move as Record<string, unknown>);
      const plant = resolveMovePlant(row);
      const xFt = typeof row.xft === "number" ? row.xft : typeof row.x === "number" ? row.x : NaN;
      const yFt = typeof row.yft === "number" ? row.yft : typeof row.y === "number" ? row.y : NaN;
      if (!plant || !Number.isFinite(xFt) || !Number.isFinite(yFt)) continue;
      const margin = Math.min(plant.spreadFt / 4, 4);
      const x = Math.min(lot.widthFt - 1, Math.max(1, xFt));
      const y = Math.min(lot.depthFt - 1, Math.max(1, yFt));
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

function validatedBudgetMoves(moves: BudgetAskMove[], lot: Lot): BudgetAskMove[] {
  const kept = lot.placed.filter((placed) => {
    const advice = adviseAt(placed.plantId, placed.x, placed.y, lot, placed.id);
    return advice?.verdict !== "no";
  });
  const accepted: BudgetAskMove[] = [];
  const working: Lot = { ...lot, placed: [...kept] };
  for (const move of moves) {
    let placedMove: BudgetAskMove | null = null;
    for (let radius = 0; radius <= 12 && !placedMove; radius += radius === 0 ? 2 : 2) {
      const offsets =
        radius === 0
          ? [[0, 0]]
          : [
              [radius, 0],
              [-radius, 0],
              [0, radius],
              [0, -radius],
              [radius, radius],
              [radius, -radius],
              [-radius, radius],
              [-radius, -radius],
            ];
      for (const [dx, dy] of offsets) {
        const x = Math.round(Math.min(lot.widthFt - 1, Math.max(1, move.xFt + dx)) * 2) / 2;
        const y = Math.round(Math.min(lot.depthFt - 1, Math.max(1, move.yFt + dy)) * 2) / 2;
        const advice = adviseAt(move.plantId, x, y, working);
        if (!advice || advice.verdict === "no") continue;
        placedMove = { ...move, xFt: x, yFt: y, note: advice.headline.slice(0, 180) };
        break;
      }
    }
    if (!placedMove) continue;
    accepted.push(placedMove);
    working.placed = [
      ...working.placed,
      { id: `design-${accepted.length}`, plantId: placedMove.plantId, x: placedMove.xFt, y: placedMove.yFt },
    ];
  }
  return accepted;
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
Budget cap: ${lot.budgetTotalUsd ?? "not set"} USD total; landscape (plants) cap: ${lot.budgetPlantsUsd ?? "not set"} USD; hardscape cap: ${lot.budgetHardscapeUsd ?? "not set"} USD. Install in estimate: ${lot.budgetIncludesInstall ? "yes" : "material only"}.
Plant unit bands:
${plantBands.filter(Boolean).join("\n")}
Hardscape bands (per sqft material, per sqft install):
${hardscape}`;
}

export const suggestWithinBudget = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(validate)
  .handler(async ({ data, context }): Promise<BudgetAskResult> => {
    if (!budgetAskEnabled()) {
      return { ok: false, error: BUDGET_ASK_GATE_MESSAGE };
    }

    const assistant = getAssistantConfig();
    if (assistant.provider === "xai" && !assistant.apiKey) {
      return {
        ok: false,
        error: "Budget suggestions need the assistant, and it is not available right now.",
      };
    }

    const quota = await consumeBudgetAskQuota(context.userId);
    if (!quota.ok) return { ok: false, error: quota.error };
    const usageDate = quota.usageDate;

    async function failAfterConsume(error: string): Promise<BudgetAskResult> {
      await releaseBudgetAskQuota(context.userId, usageDate);
      return { ok: false, error };
    }

    let prompt: string;
    let lot: Lot;
    let flags = { includeInstall: false };
    let before: ReturnType<typeof estimateLotBudget>;
    try {
    const place = getPlace(data.placeId);
    if (!place) return failAfterConsume("Unknown place");
    lot = asLot(data);
    const zone = effectiveZone(lot);
    flags = { includeInstall: lot.budgetIncludesInstall };
    before = estimateLotBudget(lot, flags);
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

    const designBrief = data.design
      ? `\nDesign brief: style=${data.design.style}; priorities=${data.design.priorities.join(", ") || "none"}; maintenance=${data.design.maintenance}; notes=${data.design.notes || "none"}. Design a complete layout for this brief within budget. Prefer plants that match the priorities.`
      : "";
    prompt = `You are Plotline. Propose plants and small layout tweaks that fit the lot AND stay within the user's budget band. Use the economics table; prefer cheaper plants when over budget. Say no to plants that do not belong in this climate.
JSON only, no markdown:
{"summary":"2 to 4 sentences about budget + layout","moves":[{"plantId":"id","xFt":0,"yFt":0,"note":"one sentence including rough cost"}]}
At most 6 moves. plantId must be from the economics list. Respect sun/shade and keep trunks off hardscape.
xFt yFt are feet from the top-left corner of the plan. ${["North is up.", "North points right.", "North points down.", "North points left."][(lot.northDeg ?? 0) / 90]} The south side of a building is sunny.

Lot ${lot.widthFt}x${lot.depthFt}ft. ${place.name}. Zone ${zone}. ${climateLabel(place.climate)}. Soil ${lot.soil}.
${economicsBlurb(lot)}${designBrief}
Spots:
${spots || "(none)"}
Placed:
${placed || "(none)"}`;
    } catch (error) {
      console.error("plotline budget ask failed", error);
      return failAfterConsume(
        "The assistant did not answer. The budget bar still shows your deterministic total.",
      );
    }

    try {
      const response = await fetch(`${assistant.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(assistant.apiKey ? { Authorization: `Bearer ${assistant.apiKey}` } : {}),
        },
        signal: AbortSignal.timeout(assistant.provider === "ollama" ? 120000 : 40000),
        body: JSON.stringify({
          model: assistant.model,
          temperature: 0.2,
          max_tokens: 900,
          ...(assistant.provider === "xai" ? { reasoning_effort: "low" } : {}),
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
      const moves = validatedBudgetMoves(parsed.moves, lot);
      if (!moves.length) {
        console.error("plotline budget ask: no valid moves", {
          summaryLength: parsed.summary.trim().length,
          rawMoves: parsed.moves.length,
        });
        return failAfterConsume("The suggestion came back with no plants that fit this lot. Try once more.");
      }
      const summaryText = parsed.summary.trim();
      const echoLike =
        /^\d+\s*to\s*\d+\s+sentences\.?$/i.test(summaryText) ||
        /^one sentence\.?$/i.test(summaryText) ||
        (/json only|no markdown/i.test(summaryText) && summaryText.length < 60);
      const summary =
        summaryText.length < 20 || echoLike
          ? `${data.design ? `A ${data.design.style} layout` : "A layout"} that fits this lot and budget: ${[...new Set(moves.map((move) => move.name))].join(", ")}.`
          : parsed.summary;

      // Drop-on-the-lot appends these moves. The cap is the whole plan: plants
      // already placed, plus the suggestion, plus hardscape.
      const trialChanges: BudgetTrialChange[] = moves.map((move) => ({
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
      if (after.overPlantsBudget) {
        return {
          ok: false,
          error:
            "The suggestion exceeded your landscape (plants) budget after checking prices. Raise the landscape budget in Lot settings or narrow the ask.",
        };
      }
      if (after.overHardscapeBudget) {
        return {
          ok: false,
          error:
            "Your hardscape is already over its budget cap. Raise the hardscape budget in Lot settings before asking.",
        };
      }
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
        summary,
        moves,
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
