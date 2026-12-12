import { prisma } from "@/lib/db/prisma";
import { isQdiiStale } from "@/lib/finance/staleness";

import { parseTencentQuotes } from "./qdii-parser";

export interface QdiiBoardItem {
  id: string;
  code: string;
  name: string;
  categoryKey: string;
  lastPriceFen: number | null;
  iopvFen: number | null;
  premiumBp: number | null;
  purchaseLimit: string | null;
  sourceType: string;
  dataAsof: string | null;
  stale: boolean;
}

export interface ManualQdiiInput {
  premiumBp: number;
  purchaseLimit: string | null;
}

const REFRESH_GUARD_MS = 10 * 60 * 1_000;
const HIGH_PREMIUM_BP = 300;

interface QdiiWatchRow {
  id: string;
  code: string;
  name: string;
  categoryKey: string;
  lastPriceFen: number | null;
  iopvFen: number | null;
  premiumBp: number | null;
  purchaseLimit: string | null;
  sourceType: string;
  dataAsof: Date | null;
  updatedAt: Date;
}

function marketPrefix(code: string): "sh" | "sz" {
  return code.startsWith("5") || code.startsWith("6") ? "sh" : "sz";
}

async function fetchQuotes(codes: string[]) {
  if (codes.length === 0) return new Map();

  const query = codes
    .map((code) => `${marketPrefix(code)}${code}`)
    .join(",");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);

  try {
    const response = await fetch(`https://qt.gtimg.cn/q=${query}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        referer: "https://quote.eastmoney.com/",
      },
    });
    if (!response.ok) {
      throw new Error(`行情接口返回 ${response.status}`);
    }
    const buffer = await response.arrayBuffer();
    const text = new TextDecoder("gbk").decode(buffer);
    return parseTencentQuotes(text);
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshQdiiWatchItems(
  { force = false }: { force?: boolean } = {},
): Promise<void> {
  const items = (await prisma.qdiiWatchItem.findMany({
    where: { sourceType: "AUTO" },
  })) as QdiiWatchRow[];
  if (items.length === 0) return;

  if (!force) {
    const recentlyUpdated = items.every(
      (item) =>
        item.dataAsof !== null &&
        Date.now() - item.updatedAt.getTime() < REFRESH_GUARD_MS,
    );
    if (recentlyUpdated) return;
  }

  const quotes = await fetchQuotes(items.map((item) => item.code));
  if (quotes.size === 0) return;

  const updates = [];
  for (const item of items) {
    const quote = quotes.get(item.code);
    if (!quote) continue;
    updates.push(
      prisma.qdiiWatchItem.update({
        where: { id: item.id },
        data: {
          lastPriceFen: quote.priceFen,
          iopvFen: quote.iopvFen,
          premiumBp: quote.premiumBp,
          dataAsof: quote.dataAsof,
        },
      }),
    );
  }

  if (updates.length > 0) {
    await prisma.$transaction(updates);
  }
}

function toBoardItem(item: {
  id: string;
  code: string;
  name: string;
  categoryKey: string;
  lastPriceFen: number | null;
  iopvFen: number | null;
  premiumBp: number | null;
  purchaseLimit: string | null;
  sourceType: string;
  dataAsof: Date | null;
}): QdiiBoardItem {
  return {
    id: item.id,
    code: item.code,
    name: item.name,
    categoryKey: item.categoryKey,
    lastPriceFen: item.lastPriceFen,
    iopvFen: item.iopvFen,
    premiumBp: item.premiumBp,
    purchaseLimit: item.purchaseLimit,
    sourceType: item.sourceType,
    dataAsof: item.dataAsof ? item.dataAsof.toISOString() : null,
    stale:
      item.dataAsof === null || isQdiiStale(new Date(), item.dataAsof),
  };
}

export async function loadQdiiBoard({
  refresh = true,
  force = false,
}: {
  refresh?: boolean;
  force?: boolean;
} = {}): Promise<QdiiBoardItem[]> {
  if (refresh) {
    try {
      await refreshQdiiWatchItems({ force });
    } catch {
      // 外部行情失败时保留缓存，不阻断页面。
    }
  }

  const items = (await prisma.qdiiWatchItem.findMany({
    orderBy: { code: "asc" },
  })) as QdiiWatchRow[];
  return items.map(toBoardItem);
}

export async function updateQdiiManualItem(
  id: string,
  input: ManualQdiiInput,
): Promise<QdiiBoardItem> {
  const premiumBp = Math.round(input.premiumBp);
  if (
    !Number.isSafeInteger(premiumBp) ||
    premiumBp < -10_000 ||
    premiumBp > 100_000
  ) {
    throw new Error("溢价率必须在 -100% 到 1000% 之间");
  }

  const purchaseLimit = input.purchaseLimit?.trim() || null;
  if (purchaseLimit && purchaseLimit.length > 100) {
    throw new Error("限购说明不能超过 100 个字");
  }

  const updated = (await prisma.qdiiWatchItem.update({
    where: { id },
    data: {
      premiumBp,
      purchaseLimit,
      sourceType: "MANUAL",
      dataAsof: new Date(),
    },
  })) as QdiiWatchRow;

  return toBoardItem(updated);
}

export function getHighPremiumItems(
  items: readonly QdiiBoardItem[],
  thresholdBp = HIGH_PREMIUM_BP,
): QdiiBoardItem[] {
  return items.filter(
    (item) =>
      !item.stale &&
      item.premiumBp !== null &&
      item.premiumBp >= thresholdBp,
  );
}

export { HIGH_PREMIUM_BP };
