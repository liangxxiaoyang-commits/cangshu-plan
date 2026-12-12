import { prisma } from "@/lib/db/prisma";
import {
  type Currency,
  type FxRates,
} from "@/lib/finance/fx";
import { isFxStale } from "@/lib/finance/staleness";

export type FxSource = "LIVE" | "CACHE" | "MANUAL" | "FALLBACK";

export interface FxSnapshot {
  rates: FxRates;
  dataAsof: Date;
  stale: boolean;
  source: FxSource;
  warning?: string;
}

const FALLBACK_RATES: FxRates = {
  CNY: 10_000,
  USD: 72_500,
  HKD: 9_300,
};

interface ErApiResponse {
  result?: string;
  rates?: Record<string, number>;
  time_last_update_unix?: number;
}

interface CachedRateRow {
  currency: string;
  rateScaled: number;
  dataAsof: Date;
}

async function readCachedRates(): Promise<{
  rates: FxRates;
  dataAsof: Date;
} | null> {
  const rows = (await prisma.exchangeRateCache.findMany({
    where: { currency: { in: ["USD", "HKD"] } },
  })) as CachedRateRow[];
  const usd = rows.find((row) => row.currency === "USD");
  const hkd = rows.find((row) => row.currency === "HKD");
  if (!usd || !hkd) return null;
  return {
    rates: {
      CNY: 10_000,
      USD: usd.rateScaled,
      HKD: hkd.rateScaled,
    },
    dataAsof: new Date(
      Math.min(
        usd.dataAsof.getTime(),
        hkd.dataAsof.getTime(),
      ),
    ),
  };
}

async function writeCachedRates(
  rates: FxRates,
  dataAsof: Date,
): Promise<void> {
  await prisma.$transaction([
    prisma.exchangeRateCache.upsert({
      where: { currency: "USD" },
      update: { rateScaled: rates.USD, dataAsof },
      create: {
        currency: "USD",
        rateScaled: rates.USD,
        dataAsof,
      },
    }),
    prisma.exchangeRateCache.upsert({
      where: { currency: "HKD" },
      update: { rateScaled: rates.HKD, dataAsof },
      create: {
        currency: "HKD",
        rateScaled: rates.HKD,
        dataAsof,
      },
    }),
  ]);
}

async function fetchLiveRates(): Promise<{
  rates: FxRates;
  dataAsof: Date;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);

  try {
    const response = await fetch(
      "https://open.er-api.com/v6/latest/CNY",
      {
        signal: controller.signal,
        cache: "no-store",
        headers: { accept: "application/json" },
      },
    );

    if (!response.ok) {
      throw new Error(`汇率接口返回 ${response.status}`);
    }

    const payload = (await response.json()) as ErApiResponse;
    const usdFromCny = payload.rates?.USD;
    const hkdFromCny = payload.rates?.HKD;

    if (
      payload.result !== "success" ||
      typeof usdFromCny !== "number" ||
      typeof hkdFromCny !== "number" ||
      usdFromCny <= 0 ||
      hkdFromCny <= 0
    ) {
      throw new Error("汇率接口数据不完整");
    }

    const usd = Math.round(10_000 / usdFromCny);
    const hkd = Math.round(10_000 / hkdFromCny);

    if (
      !Number.isSafeInteger(usd) ||
      !Number.isSafeInteger(hkd) ||
      usd <= 0 ||
      hkd <= 0
    ) {
      throw new Error("汇率换算结果异常");
    }

    const unixSeconds = payload.time_last_update_unix;
    const dataAsof =
      typeof unixSeconds === "number" && unixSeconds > 0
        ? new Date(unixSeconds * 1_000)
        : new Date();

    return {
      rates: { CNY: 10_000, USD: usd, HKD: hkd },
      dataAsof,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 获取汇率：优先使用 48 小时内缓存；过期或缺失时尝试在线接口；
 * 在线失败时降级到缓存/内置参考值，保证页面不白屏。
 */
export async function getFxRates(): Promise<FxSnapshot> {
  const now = new Date();
  let cache: { rates: FxRates; dataAsof: Date } | null = null;

  try {
    cache = await readCachedRates();
  } catch {
    cache = null;
  }

  if (cache && !isFxStale(now, cache.dataAsof)) {
    return {
      rates: cache.rates,
      dataAsof: cache.dataAsof,
      stale: false,
      source: "CACHE",
    };
  }

  try {
    const live = await fetchLiveRates();
    try {
      await writeCachedRates(live.rates, live.dataAsof);
    } catch {
      // 缓存写入失败不影响本次返回。
    }
    return {
      rates: live.rates,
      dataAsof: live.dataAsof,
      stale: isFxStale(now, live.dataAsof),
      source: "LIVE",
    };
  } catch {
    if (cache) {
      return {
        rates: cache.rates,
        dataAsof: cache.dataAsof,
        stale: isFxStale(now, cache.dataAsof),
        source: "CACHE",
        warning:
          "汇率服务暂时不可用，正在使用本地缓存；请核对汇率是否过期。",
      };
    }

    return {
      rates: FALLBACK_RATES,
      dataAsof: new Date(0),
      stale: true,
      source: "FALLBACK",
      warning:
        "汇率服务暂时不可用，已使用内置参考值；请手动核对后再保存。",
    };
  }
}

function parseRate(value: number, label: string): number {
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value >= 1_000
  ) {
    throw new Error(`${label}汇率必须是大于 0 的数字`);
  }
  const scaled = Math.round(value * 10_000);
  if (!Number.isSafeInteger(scaled) || scaled <= 0) {
    throw new Error(`${label}汇率超出可处理范围`);
  }
  return scaled;
}

export async function saveManualFxRates(
  usdCny: number,
  hkdCny: number,
): Promise<FxSnapshot> {
  const rates: FxRates = {
    CNY: 10_000,
    USD: parseRate(usdCny, "美元"),
    HKD: parseRate(hkdCny, "港币"),
  };
  const dataAsof = new Date();

  await writeCachedRates(rates, dataAsof);

  return {
    rates,
    dataAsof,
    stale: false,
    source: "MANUAL",
  };
}

export function serializeFxSnapshot(snapshot: FxSnapshot) {
  return {
    rates: snapshot.rates,
    dataAsof: snapshot.dataAsof.toISOString(),
    stale: snapshot.stale,
    source: snapshot.source,
    warning: snapshot.warning ?? null,
  };
}

export function currencyLabel(currency: Currency): string {
  if (currency === "USD") return "美元";
  if (currency === "HKD") return "港币";
  return "人民币";
}
