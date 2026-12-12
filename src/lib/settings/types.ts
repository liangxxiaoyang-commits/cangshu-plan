import type { CategoryKey } from "@/lib/finance/rebalance";

export interface SettingsDto {
  id: string;
  monthlyBudgetFen: number;
  monthlyExpenseFen: number;
  emergencyTargetMonth: number;
  emergencyMode: string;
  cashOverflowStrategy: string;
  minTradeFen: number;
  paydayOfMonth: number;
  aiProvider: string;
  aiModel: string;
}

export interface PolicyDto {
  id: string;
  versionNumber: number;
  reason: string;
  targetsBp: Record<CategoryKey, number>;
  warnBandBp: number;
  rebalanceBandBp: number;
  createdAt: string;
}

export interface InsuranceDto {
  id: string;
  name: string;
  renewalMonthDay: string;
  annualPremiumFen: number | null;
  note: string | null;
}

export interface PushChannelStatus {
  key: string;
  label: string;
  configured: boolean;
}

export interface AiKeyStatus {
  provider: string;
  label: string;
  configured: boolean;
}

export interface SettingsPageData {
  settings: SettingsDto;
  policy: PolicyDto | null;
  reminders: InsuranceDto[];
  pushChannels: PushChannelStatus[];
  aiKeys: AiKeyStatus[];
}
