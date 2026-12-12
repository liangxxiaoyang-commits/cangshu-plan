import { prisma } from "@/lib/db/prisma";
import { getFxRates, serializeFxSnapshot } from "@/lib/market/fx";

import type {
  RecordFxDto,
  RecordItemDto,
  RecordPageData,
} from "./types";

const FALLBACK_FX: RecordFxDto = {
  rates: { CNY: 10_000, USD: 72_500, HKD: 9_300 },
  dataAsof: new Date(0).toISOString(),
  stale: true,
  source: "FALLBACK",
  warning:
    "汇率服务暂时不可用，已使用内置参考值；请手动核对后再保存。",
};

export function currentMonthKey(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: process.env.APP_TIMEZONE ?? "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year ?? new Date().getFullYear()}-${month ?? "01"}`;
}

function toItemDto(item: {
  id: string;
  categoryKey: string;
  name: string;
  platform: string | null;
  currency: string;
  originalAmountFen: number;
}): RecordItemDto {
  return {
    id: item.id,
    categoryKey: item.categoryKey,
    name: item.name,
    platform: item.platform ?? "",
    currency: item.currency,
    amountYuan: (item.originalAmountFen / 100).toFixed(2),
  };
}

export async function loadRecordPageData(): Promise<RecordPageData> {
  const [settings, latest] = await Promise.all([
    prisma.userSettings.findUnique({ where: { id: "default" } }),
    prisma.monthlySnapshot.findFirst({
      orderBy: { recordedAt: "desc" },
      include: { items: true },
    }),
  ]);

  let fx: RecordFxDto;
  try {
    fx = serializeFxSnapshot(await getFxRates());
  } catch {
    fx = FALLBACK_FX;
  }

  return {
    latest: latest
      ? {
          monthKey: latest.monthKey,
          items: latest.items.map(toItemDto),
        }
      : null,
    fx,
    monthlyBudgetFen: settings?.monthlyBudgetFen ?? 500_000,
    defaultMonthKey: currentMonthKey(),
  };
}
