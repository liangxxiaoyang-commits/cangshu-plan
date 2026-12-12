import type {
  InsuranceReminder,
  PolicyVersion,
  UserSettings,
} from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { parseTargets } from "@/lib/plan/draft";

import type {
  AiKeyStatus,
  InsuranceDto,
  PolicyDto,
  PushChannelStatus,
  SettingsDto,
  SettingsPageData,
} from "./types";

function toSettingsDto(settings: UserSettings): SettingsDto {
  return {
    id: settings.id,
    monthlyBudgetFen: settings.monthlyBudgetFen,
    monthlyExpenseFen: settings.monthlyExpenseFen,
    emergencyTargetMonth: settings.emergencyTargetMonth,
    emergencyMode: settings.emergencyMode,
    cashOverflowStrategy: settings.cashOverflowStrategy,
    minTradeFen: settings.minTradeFen,
    paydayOfMonth: settings.paydayOfMonth,
    aiProvider: settings.aiProvider,
    aiModel: settings.aiModel,
  };
}

function toPolicyDto(policy: PolicyVersion): PolicyDto | null {
  try {
    return {
      id: policy.id,
      versionNumber: policy.versionNumber,
      reason: policy.reason,
      targetsBp: parseTargets(policy.targetsBpJson),
      warnBandBp: policy.warnBandBp,
      rebalanceBandBp: policy.rebalanceBandBp,
      createdAt: policy.createdAt.toISOString(),
    };
  } catch {
    return null;
  }
}

function toInsuranceDto(reminder: InsuranceReminder): InsuranceDto {
  return {
    id: reminder.id,
    name: reminder.name,
    renewalMonthDay: reminder.renewalMonthDay,
    annualPremiumFen: reminder.annualPremiumFen,
    note: reminder.note,
  };
}

function loadPushChannels(): PushChannelStatus[] {
  return [
    {
      key: "SERVERCHAN_KEY",
      label: "微信（Server酱）",
      configured: Boolean(process.env.SERVERCHAN_KEY),
    },
    {
      key: "PUSHPLUS_TOKEN",
      label: "微信（PushPlus）",
      configured: Boolean(process.env.PUSHPLUS_TOKEN),
    },
    {
      key: "FEISHU_WEBHOOK_URL",
      label: "飞书群机器人",
      configured: Boolean(process.env.FEISHU_WEBHOOK_URL),
    },
    {
      key: "NTFY_TOPIC",
      label: "ntfy 推送",
      configured: Boolean(process.env.NTFY_TOPIC),
    },
    {
      key: "RESEND_API_KEY",
      label: "邮件（Resend）",
      configured: Boolean(
        process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO,
      ),
    },
  ];
}

function loadAiKeys(): AiKeyStatus[] {
  return [
    {
      provider: "openrouter",
      label: "OpenRouter",
      configured: Boolean(process.env.OPENROUTER_API_KEY),
    },
    {
      provider: "google",
      label: "Google Gemini",
      configured: Boolean(
        process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      ),
    },
    {
      provider: "openai",
      label: "OpenAI",
      configured: Boolean(process.env.OPENAI_API_KEY),
    },
    {
      provider: "anthropic",
      label: "Anthropic Claude",
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  ];
}

export async function loadSettingsData(): Promise<SettingsPageData | null> {
  const [settings, policy, reminders] = await Promise.all([
    prisma.userSettings.findUnique({ where: { id: "default" } }),
    prisma.policyVersion.findFirst({
      where: { isActive: true },
      orderBy: { versionNumber: "desc" },
    }),
    prisma.insuranceReminder.findMany({
      orderBy: { renewalMonthDay: "asc" },
    }),
  ]);

  if (!settings) return null;

  return {
    settings: toSettingsDto(settings),
    policy: policy ? toPolicyDto(policy) : null,
    reminders: reminders.map(toInsuranceDto),
    pushChannels: loadPushChannels(),
    aiKeys: loadAiKeys(),
  };
}
