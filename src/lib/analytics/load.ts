import { prisma } from "@/lib/db/prisma";
import { computeModifiedDietzSeries } from "@/lib/finance/returns";
import { buildCategoryValues } from "@/lib/plan/draft";
import type { CategoryKey } from "@/lib/finance/rebalance";

import type { AnalyticsRow } from "./types";

const EMPTY_VALUES: Record<CategoryKey, number> = {
  cash: 0,
  fixed_income: 0,
  global_equity: 0,
  gold: 0,
};

interface AnalyticsSnapshotRow {
  monthKey: string;
  recordedAt: Date;
  totalValueFen: number;
  newContributionFen: number;
  items: Array<{
    categoryKey: string;
    amountCNYFen: number;
  }>;
}

interface AnalyticsRecommendationRow {
  monthKey: string;
  createdAt: Date;
  items: Array<{
    suggestedFen: number;
    status: string;
  }>;
}

export async function loadAnalyticsData(): Promise<AnalyticsRow[]> {
  const [snapshots, recommendations] = await Promise.all([
    prisma.monthlySnapshot.findMany({
      orderBy: { monthKey: "asc" },
      include: { items: true },
    }) as Promise<AnalyticsSnapshotRow[]>,
    prisma.recommendation.findMany({
      orderBy: { createdAt: "desc" },
      include: { items: true },
    }) as Promise<AnalyticsRecommendationRow[]>,
  ]);

  if (snapshots.length === 0) return [];

  const latestRecommendationByMonth = new Map<
    string,
    (typeof recommendations)[number]
  >();
  for (const recommendation of recommendations) {
    if (!latestRecommendationByMonth.has(recommendation.monthKey)) {
      latestRecommendationByMonth.set(
        recommendation.monthKey,
        recommendation,
      );
    }
  }

  const series = computeModifiedDietzSeries(
    snapshots.map((snapshot) => ({
      totalValueFen: snapshot.totalValueFen,
      newContributionFen: snapshot.newContributionFen,
    })),
  );

  return snapshots.map((snapshot, index) => {
    let values = EMPTY_VALUES;
    try {
      values = buildCategoryValues(snapshot.items);
    } catch {
      values = EMPTY_VALUES;
    }

    const recommendation = latestRecommendationByMonth.get(
      snapshot.monthKey,
    );
    let checkIn: AnalyticsRow["checkIn"] = null;

    if (recommendation) {
      const actionable = recommendation.items.filter(
        (item) => item.suggestedFen > 0,
      );
      const total = actionable.length;
      const confirmed = actionable.filter(
        (item) => item.status === "CONFIRMED",
      ).length;
      checkIn = {
        confirmed,
        total,
        rateBp:
          total > 0
            ? Math.round((confirmed * 10_000) / total)
            : null,
      };
    }

    const point = series[index] ?? {
      profitFen: 0,
      returnBp: 0,
      cumCostFen: 0,
    };

    return {
      monthKey: snapshot.monthKey,
      recordedAt: snapshot.recordedAt.toISOString(),
      totalValueFen: snapshot.totalValueFen,
      newContributionFen: snapshot.newContributionFen,
      profitFen: point.profitFen,
      returnBp: point.returnBp,
      cumCostFen: point.cumCostFen,
      values,
      checkIn,
    };
  });
}
