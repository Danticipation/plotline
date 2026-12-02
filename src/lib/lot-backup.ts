import { lotPayloadSchema, type LotPayload } from "@/lib/lot-schema";

export const BACKUP_FILE_VERSION = 1;

export type LotBackupFile = {
  version: typeof BACKUP_FILE_VERSION;
  exportedAt: string;
} & LotPayload;

export function buildBackupFile(payload: LotPayload): LotBackupFile {
  return {
    version: BACKUP_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
}

export function parseBackupFile(raw: unknown): LotPayload {
  if (!raw || typeof raw !== "object") throw new Error("Invalid backup file");
  const data = raw as Record<string, unknown>;
  return lotPayloadSchema.parse({
    lot: data.lot,
    unit: data.unit,
    configured: data.configured,
  });
}

export function parseBackupText(text: string): LotPayload {
  return parseBackupFile(JSON.parse(text) as unknown);
}

export function downloadLotBackup(payload: LotPayload) {
  const file = buildBackupFile(payload);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = (payload.lot.name || "plotline").replace(/[^\w.-]+/g, "-").slice(0, 40);
  anchor.href = url;
  anchor.download = `${safeName || "plotline"}-backup.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}