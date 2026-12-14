import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

let cachedLocal: Record<string, string> | null | undefined;

export function parseEnvLocal(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) out[key] = value;
  }
  return out;
}

function readLocalEnv(): Record<string, string> {
  if (cachedLocal !== undefined) return cachedLocal ?? {};
  try {
    const path = join(process.cwd(), ".env.local");
    cachedLocal = existsSync(path) ? parseEnvLocal(readFileSync(path, "utf8")) : {};
  } catch {
    cachedLocal = {};
  }
  return cachedLocal;
}

function setting(name: string): string | undefined {
  const fromEnv = process.env[name]?.trim();
  if (fromEnv) return fromEnv;
  return readLocalEnv()[name]?.trim() || undefined;
}

export function getXaiApiKey(): string | null {
  return setting("XAI_API_KEY") ?? null;
}

export function budgetAskEnabledFromSettings(): boolean {
  return setting("BUDGET_ASK_ENABLED") === "true";
}

export function askDailyLimitFromSettings(): number {
  const parsed = Number(setting("ASK_DAILY_LIMIT"));
  if (!Number.isFinite(parsed) || parsed < 1) return 3;
  return Math.floor(parsed);
}

export type AssistantConfig = {
  provider: "xai" | "ollama";
  baseUrl: string;
  model: string;
  apiKey: string | null;
};

export function getAssistantConfig(): AssistantConfig {
  const providerSetting = setting("ASSISTANT_PROVIDER")?.toLowerCase();
  const xaiKey = getXaiApiKey();
  const preferOllama = providerSetting === "ollama" || (!xaiKey && providerSetting !== "xai");
  if (!preferOllama && xaiKey) {
    return {
      provider: "xai",
      baseUrl: "https://api.x.ai/v1",
      model: setting("XAI_MODEL") ?? "grok-4.5",
      apiKey: xaiKey,
    };
  }
  return {
    provider: "ollama",
    baseUrl: (setting("OLLAMA_BASE_URL") ?? "http://127.0.0.1:11434/v1").replace(/\/+$/, ""),
    model: setting("OLLAMA_MODEL") ?? "llama3.1:8b",
    apiKey: xaiKey,
  };
}
