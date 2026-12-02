import { createContext, useContext, type ReactNode } from "react";
import { useLotSync } from "@/hooks/use-lot-sync";

export type LotSyncApi = ReturnType<typeof useLotSync>;

const LotSyncContext = createContext<LotSyncApi | null>(null);

export function LotSyncProvider({ children }: { children: ReactNode }) {
  const api = useLotSync();
  return <LotSyncContext.Provider value={api}>{children}</LotSyncContext.Provider>;
}

export function useLotSyncApi() {
  return useContext(LotSyncContext);
}