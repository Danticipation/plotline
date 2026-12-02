import { createServerFn } from "@tanstack/react-start";
import { consumeAskQuota, releaseAskQuota } from "@/lib/ask-quota.functions";
import { authMiddleware } from "@/lib/auth/middleware";
import { adviseAt, effectiveZone, plantsForPrompt } from "@/lib/advice";
import { climateLabel, getPlace } from "@/lib/climate";
import { getPlant } from "@/lib/plants";
import {
  isKnownSpotKind,
  normalizeSpotKind,
  type Lot,
  Soil,
  Spot,
  SpotKind,
  Sun,
} from "@/lib/types";

type AskSpot = {
  name: string;
  kind: SpotKind;
  x: number;
  y: number;
  w: number;
  h: number;
  sun: Sun;
};

type AskPlaced = { plantId: string; x: number; y: number };

export type AskInput = {
  placeId: string;
  zoneOverride: string | null;
  soil: Soil;
  name: string;
  widthFt: number;
  depthFt: number;
  spots: AskSpot[];
  placed: AskPlaced[];
};

export type AskMove = { plantId: string; name: string; xFt: number; yFt: number; note: string };

export type AskResult =
  { ok: true; summary: string; moves: AskMove[] } | { ok: false; error: string };

function isSoil(value: unknown): value is Soil {
  return value === "loam" || value === "clay" || value === "sand" || value === "unknown";
}

function asNum(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error("Bad number");
  }
  return value;
}

function validate(input: unknown): AskInput {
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
  const spots: AskSpot[] = data.spots.map((spot) => {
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
  const placed: AskPlaced[] = data.placed.map((plant) => {
    if (!plant || typeof plant !== "object") throw new Error("Bad plant");
    const row = plant as Record<string, unknown>;
    if (typeof row.plantId !== "string" || !getPlant(row.plantId)) throw new Error("Bad plant");
    return { plantId: row.plantId, x: asNum(row.x, -20, 600), y: asNum(row.y, -20, 600) };
  });
  return {
    placeId: data.placeId,
    zoneOverride: typeof data.zoneOverride === "string" ? data.zoneOverride : null,
    soil: data.soil,
    name: data.name,
    widthFt,
    depthFt,
    spots,
    placed,
  };
}

function asLot(input: AskInput): Lot {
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
    budgetTotalUsd: null,
    budgetIncludesInstall: false,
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

function parseMoves(raw: string, lot: Lot): { summary: string; moves: AskMove[] } {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("unreadable");
  const parsed = JSON.parse(body.slice(start, end + 1)) as { summary?: unknown; moves?: unknown };
  const summary = typeof parsed.summary === "string" ? parsed.summary.slice(0, 900) : "";
  const moves: AskMove[] = [];
  if (Array.isArray(parsed.moves)) {
    for (const move of parsed.moves.slice(0, 4)) {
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

export const askPlotline = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(validate)
  .handler(async ({ data, context }): Promise<AskResult> => {
    const quota = await consumeAskQuota(context.userId);
    if (!quota.ok) return { ok: false, error: quota.error };
    const consumedCount = quota.used;

    async function failAfterConsume(error: string): Promise<AskResult> {
      await releaseAskQuota(context.userId, consumedCount);
      return { ok: false, error };
    }

    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return failAfterConsume(
        "The written layout needs the assistant, and it is not available right now.",
      );
    }

    const place = getPlace(data.placeId);
    if (!place) return failAfterConsume("Unknown place");
    const lot = asLot(data);
    const zone = effectiveZone(lot);
    const catalog = plantsForPrompt(lot)
      .map(
        (plant) =>
          `${plant.id}|${plant.name}|${plant.sun}|${plant.heightFt}x${plant.spreadFt}ft|${plant.water}`,
      )
      .join("\n");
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
        return `${known?.name ?? plant.plantId} @${Math.round(plant.x)},${Math.round(plant.y)} ${advice?.verdict ?? ""}: ${line.slice(0, 140)}`;
      })
      .join("\n");

    const prompt = `You are Plotline. Say no when a plant does not belong. North is up. South of a building is sunny.
JSON only, no markdown:
{"summary":"2 to 4 sentences","moves":[{"plantId":"id","xFt":0,"yFt":0,"note":"one sentence"}]}
At most 4 moves. plantId must be copied from the catalog. Keep trunks inside the lot and off houses, patios, paths, and water. Shade plants go in shade beds. If a planted line is NO, say to pull it out and do not repeat it.
xFt yFt are feet from the northwest corner.

Lot ${lot.widthFt}x${lot.depthFt}ft. ${place.name}. Zone ${zone}. ${climateLabel(place.climate)}. Rain ${place.rainIn}in. Soil ${lot.soil}.
Spots:
${spots || "(none)"}
Planted:
${placed || "(none)"}
Catalog:
${catalog}`;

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
          `The assistant did not answer (${response.status}). The yes or no on each plant still stands.`,
        );
      }
      const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
      const text = textOf(body.choices?.[0]?.message?.content);
      const parsed = parseMoves(text, lot);
      if (!parsed.summary) return failAfterConsume("The layout came back empty. Try once more.");
      return { ok: true, summary: parsed.summary, moves: parsed.moves };
    } catch (error) {
      console.error("plotline ask failed", error);
      if (error instanceof Error && error.name === "TimeoutError") {
        return failAfterConsume(
          "The layout took too long. The yes or no on each plant still stands.",
        );
      }
      return failAfterConsume(
        "The assistant did not answer. The yes or no on each plant still stands.",
      );
    }
  });
