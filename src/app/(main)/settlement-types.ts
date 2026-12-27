export interface WeekOpt {
  id: number;
  label: string;
  settled?: boolean;
}
export interface GuildOpt {
  id: number;
  order: number;
  name: string;
}

export type { SettlementRow, SettlementResult } from "@/lib/settlement";
