import { buildRecommendationDigest } from "@/lib/finance/digest";
import {
  CATEGORY_KEYS,
  validatePolicyTargets,
  type CategoryAllocation,
  type CategoryKey,
  type RebalanceResult,
} from "@/lib/finance/rebalance";

export interface SnapshotDraftInput {
  monthKey: string;
  fxAsof: Date;
  newContributionFen: number;
  note?: string | null;
}

export interface PolicyDraftInput {
  id: string;
  targetsBpJson: string;
  warnBandBp: number;
  rebalanceBandBp: number;
}

export interface SettingsDraftInput {
  emergencyMode: string;
  cashOverflowStrategy: string;
  minTradeFen: number;
  monthlyExpenseFen: number;
  emergencyTargetMonth: number;
  monthlyBudgetFen: number;
}

export interface RecommendationDraftItem {
  categoryKey: CategoryKey;
  action: CategoryAllocation["action"];
  suggestedFen: number;
  driftBp: number;
  reason: string;
}

export interface RecommendationDraft {
  digest: string;
  summary: string;
  items: RecommendationDraftItem[];
  inputsJson: string;
}

export function formatFen(fen: number): string {
  const sign = fen < 0 ? "-" : "";
  const absoluteFen = Math.abs(fen);
  const yuan = Math.floor(absoluteFen / 100).toLocaleString("zh-CN");
  const cents = String(absoluteFen % 100).padStart(2, "0");
  return `${sign}${yuan}.${cents}`;
}

export function parseTargets(
  targetsBpJson: string,
): Record<CategoryKey, number> {
  let raw: unknown;
  try {
    raw = JSON.parse(targetsBpJson);
  } catch {
    throw new Error("政策目标 JSON 无法解析");
  }

  if (typeof raw !== "object" || raw === null) {
    throw new Error("政策目标 JSON 必须是对象");
  }

  const record = raw as Record<string, unknown>;
  const targets = {} as Record<CategoryKey, number>;

  for (const key of CATEGORY_KEYS) {
    const value = record[key];
    if (typeof value !== "number") {
      throw new Error(`政策目标缺少 ${key} 或类型不是数字`);
    }
    targets[key] = value;
  }

  validatePolicyTargets(targets);
  return targets;
}

export function buildCategoryValues(
  items: ReadonlyArray<{
    categoryKey: string;
    amountCNYFen: number;
  }>,
): Record<CategoryKey, number> {
  const values = Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, 0]),
  ) as Record<CategoryKey, number>;

  for (const item of items) {
    if (!(CATEGORY_KEYS as readonly string[]).includes(item.categoryKey)) {
      throw new Error(`未知资产大类：${item.categoryKey}`);
    }
    if (
      !Number.isSafeInteger(item.amountCNYFen) ||
      item.amountCNYFen < 0
    ) {
      throw new Error(
        `${item.categoryKey} 的金额必须为非负安全整数分`,
      );
    }
    values[item.categoryKey as CategoryKey] += item.amountCNYFen;
  }

  return values;
}

function buildSummary(computed: RebalanceResult): string {
  if (computed.status === "EMERGENCY_FIRST") {
    return "优先补足应急金";
  }
  if (computed.allocatedFen > 0) {
    return "本月按缺口优先买入";
  }
  return "本月无需操作";
}

function formatDriftPercent(driftBp: number): string {
  const digits = Math.abs(driftBp) < 100 ? 2 : 1;
  return `${(Math.abs(driftBp) / 100).toFixed(digits)}%`;
}

function buildItemReason(
  item: CategoryAllocation,
  settings: SettingsDraftInput,
): string {
  if (item.action === "FILL_EMERGENCY") {
    const modeLabel =
      settings.emergencyMode === "STRICT"
        ? "优先补满应急金"
        : "按目标比例同步";
    return `应急金缺口未补满，按「${modeLabel}」规则补足`;
  }

  if (item.action === "BUY") {
    if (item.driftBp < 0) {
      return `低于目标 ${formatDriftPercent(item.driftBp)}，使用新增资金补足`;
    }
    return `本次分配后已接近或略高于目标（${item.driftBp > 0 ? "+" : ""}${formatDriftPercent(item.driftBp)}），请留意长期占比`;
  }

  if (item.driftLevel === "REBALANCE_REQUIRED" && item.driftBp > 0) {
    return `超出目标 ${formatDriftPercent(item.driftBp)}，建议暂不追加`;
  }

  if (item.driftLevel === "REBALANCE_REQUIRED" && item.driftBp < 0) {
    return `低于目标 ${formatDriftPercent(item.driftBp)}，可用后续资金补足`;
  }

  return "已达标，维持持有";
}

/**
 * 生成可持久化的月度建议草稿（纯函数，不访问数据库）。
 */
export function buildRecommendationDraft(input: {
  snapshot: SnapshotDraftInput;
  policy: PolicyDraftInput;
  settings: SettingsDraftInput;
  categoryValues: Record<CategoryKey, number>;
  computed: RebalanceResult;
}): RecommendationDraft {
  const { snapshot, policy, settings, categoryValues, computed } = input;

  const cashCapFen =
    settings.monthlyExpenseFen * settings.emergencyTargetMonth;
  if (!Number.isSafeInteger(cashCapFen)) {
    throw new Error("应急金封顶金额超出安全整数范围");
  }

  const digest = buildRecommendationDigest({
    monthKey: snapshot.monthKey,
    policyVersionId: policy.id,
    newContributionFen: snapshot.newContributionFen,
    fxAsof: snapshot.fxAsof,
    buckets: CATEGORY_KEYS.map((categoryKey) => ({
      categoryKey,
      currentFen: categoryValues[categoryKey],
    })),
    settings: {
      emergencyMode: settings.emergencyMode,
      cashOverflowStrategy: settings.cashOverflowStrategy,
      cashCapFen,
      minTradeFen: settings.minTradeFen,
    },
  });

  const summary = buildSummary(computed);

  const items: RecommendationDraftItem[] = computed.items.map((item) => ({
    categoryKey: item.categoryKey,
    action: item.action,
    suggestedFen: item.allocFen,
    driftBp: item.driftBp,
    reason: buildItemReason(item, settings),
  }));

  const inputsJson = JSON.stringify({
    snapshot: {
      monthKey: snapshot.monthKey,
      fxAsof: snapshot.fxAsof.toISOString(),
      newContributionFen: snapshot.newContributionFen,
      note: snapshot.note ?? null,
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

  return { digest, summary, items, inputsJson };
}
