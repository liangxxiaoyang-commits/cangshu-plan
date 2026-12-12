import type {
  MonthlySnapshot,
  PolicyVersion,
  Recommendation,
  RecommendationItem,
  SnapshotItem,
  UserSettings,
} from "@prisma/client";

import { hasPrismaErrorCode } from "@/lib/db/errors";
import { prisma } from "@/lib/db/prisma";
import {
  CATEGORY_KEYS,
  computeRebalance,
  type CashOverflowStrategy,
  type CategoryKey,
  type EmergencyMode,
  type RebalanceResult,
} from "@/lib/finance/rebalance";
import {
  buildCategoryValues,
  buildRecommendationDraft,
  parseTargets,
  type RecommendationDraft,
} from "./draft";

export type SnapshotWithItems = MonthlySnapshot & {
  items: SnapshotItem[];
};

export type RecommendationWithItems = Recommendation & {
  items: RecommendationItem[];
};

export interface DashboardReady {
  status: "READY";
  settings: UserSettings;
  policy: PolicyVersion;
  snapshot: SnapshotWithItems;
  computed: RebalanceResult;
  recommendation: RecommendationWithItems | null;
  categoryValues: Record<CategoryKey, number>;
  cashMonthsTenths: number;
  cashCapFen: number;
  totalValueFen: number;
  cashGapFen: number;
}

export type DashboardState =
  | { status: "NEEDS_SETTINGS" }
  | { status: "NEEDS_POLICY"; settings: UserSettings }
  | {
      status: "NEEDS_SNAPSHOT";
      settings: UserSettings;
      policy: PolicyVersion;
    }
  | {
      status: "CONFIG_ERROR";
      message: string;
      settings?: UserSettings;
      policy?: PolicyVersion;
    }
  | DashboardReady;

function normalizeEmergencyMode(value: string): EmergencyMode {
  return value === "STRICT" ? "STRICT" : "PROPORTIONAL";
}

function normalizeCashOverflowStrategy(
  value: string,
): CashOverflowStrategy {
  return value === "FIXED_INCOME" ? "FIXED_INCOME" : "PROPORTIONAL";
}

async function ensureRecommendation(
  draft: RecommendationDraft,
  snapshot: SnapshotWithItems,
  policy: PolicyVersion,
): Promise<RecommendationWithItems> {
  const existing = await prisma.recommendation.findUnique({
    where: { digest: draft.digest },
    include: { items: true },
  });
  if (existing) return existing;

  try {
    return await prisma.recommendation.create({
      data: {
        monthKey: snapshot.monthKey,
        policyVersionId: policy.id,
        dataAsof: snapshot.fxAsof,
        digest: draft.digest,
        inputsJson: draft.inputsJson,
        summary: draft.summary,
        status: draft.items.some((item) => item.suggestedFen > 0)
          ? "PROPOSED"
          : "SKIPPED",
        items: {
          create: draft.items.map((item) => ({
            categoryKey: item.categoryKey,
            action: item.action,
            suggestedFen: item.suggestedFen,
            driftBp: item.driftBp,
            reason: item.reason,
          })),
        },
      },
      include: { items: true },
    });
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2002")) {
      const found = await prisma.recommendation.findUnique({
        where: { digest: draft.digest },
        include: { items: true },
      });
      if (found) return found;
    }
    throw error;
  }
}

export async function loadDashboardData(): Promise<DashboardState> {
  const settings = await prisma.userSettings.findUnique({
    where: { id: "default" },
  });
  if (!settings) {
    return { status: "NEEDS_SETTINGS" };
  }

  const policy = await prisma.policyVersion.findFirst({
    where: { isActive: true },
    orderBy: { versionNumber: "desc" },
  });
  if (!policy) {
    return { status: "NEEDS_POLICY", settings };
  }

  const snapshot = await prisma.monthlySnapshot.findFirst({
    orderBy: { recordedAt: "desc" },
    include: { items: true },
  });
  if (!snapshot) {
    return { status: "NEEDS_SNAPSHOT", settings, policy };
  }

  try {
    const targets = parseTargets(policy.targetsBpJson);
    const categoryValues = buildCategoryValues(snapshot.items);
    const totalValueFen = CATEGORY_KEYS.reduce(
      (sum, key) => sum + categoryValues[key],
      0,
    );

    const cashCapFen =
      settings.monthlyExpenseFen * settings.emergencyTargetMonth;
    if (!Number.isSafeInteger(cashCapFen)) {
      throw new Error("应急金封顶金额超出安全整数范围");
    }

    const cashMonthsTenths =
      settings.monthlyExpenseFen > 0
        ? Math.round(
            (categoryValues.cash * 10) / settings.monthlyExpenseFen,
          )
        : 0;
    const cashGapFen = Math.max(
      0,
      cashCapFen - categoryValues.cash,
    );

    const computed = computeRebalance({
      buckets: CATEGORY_KEYS.map((categoryKey) => ({
        categoryKey,
        currentFen: categoryValues[categoryKey],
        targetBp: targets[categoryKey],
      })),
      cashCapFen,
      emergencyMode: normalizeEmergencyMode(settings.emergencyMode),
      cashOverflowStrategy: normalizeCashOverflowStrategy(
        settings.cashOverflowStrategy,
      ),
      newContributionFen: snapshot.newContributionFen,
      minTradeFen: settings.minTradeFen,
      warnBandBp: policy.warnBandBp,
      rebalanceBandBp: policy.rebalanceBandBp,
    });

    let recommendation: RecommendationWithItems | null = null;
    if (snapshot.newContributionFen > 0) {
      const draft = buildRecommendationDraft({
        snapshot: {
          monthKey: snapshot.monthKey,
          fxAsof: snapshot.fxAsof,
          newContributionFen: snapshot.newContributionFen,
          note: snapshot.note,
        },
        policy: {
          id: policy.id,
          targetsBpJson: policy.targetsBpJson,
          warnBandBp: policy.warnBandBp,
          rebalanceBandBp: policy.rebalanceBandBp,
        },
        settings: {
          emergencyMode: settings.emergencyMode,
          cashOverflowStrategy: settings.cashOverflowStrategy,
          minTradeFen: settings.minTradeFen,
          monthlyExpenseFen: settings.monthlyExpenseFen,
          emergencyTargetMonth: settings.emergencyTargetMonth,
          monthlyBudgetFen: settings.monthlyBudgetFen,
        },
        categoryValues,
        computed,
      });
      recommendation = await ensureRecommendation(
        draft,
        snapshot,
        policy,
      );
    }

    return {
      status: "READY",
      settings,
      policy,
      snapshot,
      computed,
      recommendation,
      categoryValues,
      cashMonthsTenths,
      cashCapFen,
      totalValueFen,
      cashGapFen,
    };
  } catch (error) {
    return {
      status: "CONFIG_ERROR",
      message:
        error instanceof Error ? error.message : "配置或数据错误",
      settings,
      policy,
    };
  }
}
