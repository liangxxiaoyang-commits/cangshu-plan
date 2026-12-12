export interface RecordItemDto {
  id: string;
  categoryKey: string;
  name: string;
  platform: string;
  currency: string;
  amountYuan: string;
}

export interface RecordFxDto {
  rates: {
    CNY: number;
    USD: number;
    HKD: number;
  };
  dataAsof: string;
  stale: boolean;
  source: string;
  warning: string | null;
}

export interface RecordPageData {
  latest: {
    monthKey: string;
    items: RecordItemDto[];
  } | null;
  fx: RecordFxDto;
  monthlyBudgetFen: number;
  defaultMonthKey: string;
}
