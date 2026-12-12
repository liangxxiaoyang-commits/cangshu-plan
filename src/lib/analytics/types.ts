import type { CategoryKey } from "@/lib/finance/rebalance";

export interface AnalyticsCheckIn {
  confirmed: number;
  total: number;
  /** 0~10000；没有可执行项时为 null */
  rateBp: number | null;
}

export interface AnalyticsRow {
  monthKey: string;
  recordedAt: string;
  totalValueFen: number;
  newContributionFen: number;
  profitFen: number;
  returnBp: number;
  cumCostFen: number;
  values: Record<CategoryKey, number>;
  checkIn: AnalyticsCheckIn | null;
}
