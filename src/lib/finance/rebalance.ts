/**
 * 仓鼠计划 - 增量再平衡核心算法（纯函数）
 *
 * 金额统一使用整数分（fen），比例统一使用整数基点（bp）。
 * 100.00 元 = 10_000 fen；1% = 100 bp；100% = 10_000 bp。
 *
 * 本文件不允许出现浮点数累加金额；除显示文案外，所有计算均使用整数运算。
 */

import {
  FinanceValidationError,
  type FinanceValidationCode,
} from "./errors";

export { FinanceValidationError } from "./errors";
export type { FinanceValidationCode } from "./errors";

export const CATEGORY_KEYS = [
  "cash",
  "fixed_income",
  "global_equity",
  "gold",
] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export type EmergencyMode = "STRICT" | "PROPORTIONAL";
export type CashOverflowStrategy = "PROPORTIONAL" | "FIXED_INCOME";
export type DriftLevel = "NORMAL" | "WARNING" | "REBALANCE_REQUIRED";
export type AllocationStatus =
  | "NO_CONTRIBUTION"
  | "EMERGENCY_FIRST"
  | "ALLOCATED";
export type AllocationAction = "FILL_EMERGENCY" | "BUY" | "HOLD";

export const POLICY_TOTAL_BP = 10_000;
export const DEFAULT_WARN_BAND_BP = 500;
export const DEFAULT_REBALANCE_BAND_BP = 1_000;
export const DEFAULT_MIN_TRADE_FEN = 10_000;
export const ROUND_UNIT_FEN = 1_000;

export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  cash: "应急现金",
  fixed_income: "稳健固收",
  global_equity: "全球权益",
  gold: "黄金",
};

export interface BucketInput {
  categoryKey: CategoryKey;
  /** 当前市值，单位：分 */
  currentFen: number;
  /** 政策目标权重，单位：bp */
  targetBp: number;
}

export interface RebalanceInput {
  buckets: readonly BucketInput[];
  /** 应急金封顶金额，单位：分 */
  cashCapFen: number;
  emergencyMode: EmergencyMode;
  cashOverflowStrategy: CashOverflowStrategy;
  /** 本月新增可投资金额，单位：分；<= 0 表示本月无新增 */
  newContributionFen: number;
  /** 单笔最小交易额，单位：分；默认 100.00 元 */
  minTradeFen?: number;
  warnBandBp?: number;
  rebalanceBandBp?: number;
}

export interface CategoryAllocation {
  categoryKey: CategoryKey;
  currentFen: number;
  targetBp: number;
  /**
   * 非现金大类为归一化后的有效权重（合计 10_000 bp）；
   * 现金大类保留政策目标权重，便于展示。
   */
  effectiveBp: number;
  /** 现金为应急金封顶金额；非现金为按剩余资金计算的理论市值 */
  idealFen: number;
  /** 距离理论市值的缺口，单位：分 */
  deficitFen: number;
  allocFen: number;
  valueAfterFen: number;
  /** 总资产占比，用于环形图/占比展示；所有大类合计约 10_000 bp */
  actualBp: number;
  /**
   * 偏离度计算基准：
   * - 现金：总资产占比（与政策目标 bp 比较）；
   * - 非现金：非现金内部归一化占比（与 effectiveBp 比较，合计 10_000 bp）。
   */
  basisBp: number;
  /** basisBp - effectiveBp */
  driftBp: number;
  driftLevel: DriftLevel;
  action: AllocationAction;
}

export interface RebalanceResult {
  status: AllocationStatus;
  newContributionFen: number;
  allocatedFen: number;
  cashCapFen: number;
  cashGapFen: number;
  isCashCapped: boolean;
  items: CategoryAllocation[];
  warnings: string[];
}

interface NormalizedBucket {
  categoryKey: CategoryKey;
  currentFen: number;
  targetBp: number;
}

function isNonNegativeSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function assertNonNegativeSafeInteger(
  value: number,
  field: string,
  code: FinanceValidationCode = "AMOUNT_INVALID",
): void {
  if (!isNonNegativeSafeInteger(value)) {
    throw new FinanceValidationError(
      code,
      `${field} 必须为非负安全整数，当前值：${String(value)}`,
    );
  }
}

function mulDivRound(
  value: number,
  multiplier: number,
  divisor: number,
): number {
  return Math.round((value * multiplier) / divisor);
}

/**
 * 按权重把整数金额拆分，使用「最大余数法」保证：
 * 1. 每一项都是整数；
 * 2. sum(result) 严格等于 totalFen；
 * 3. 相同输入永远得到相同结果。
 */
function allocateInteger(totalFen: number, weights: readonly number[]): number[] {
  if (totalFen <= 0) {
    return weights.map(() => 0);
  }

  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) {
    return weights.map(() => 0);
  }

  const shares = weights.map((weight) =>
    Math.floor((totalFen * weight) / totalWeight),
  );
  const remainders = weights.map(
    (weight) => (totalFen * weight) % totalWeight,
  );
  const leftover =
    totalFen - shares.reduce((sum, share) => sum + share, 0);

  const order = weights
    .map((_, index) => index)
    .sort((a, b) => {
      const remainderDiff = remainders[b]! - remainders[a]!;
      if (remainderDiff !== 0) return remainderDiff;
      const weightDiff = weights[b]! - weights[a]!;
      if (weightDiff !== 0) return weightDiff;
      return a - b;
    });

  for (let i = 0; i < leftover; i += 1) {
    const index = order[i % order.length]!;
    shares[index] = shares[index]! + 1;
  }

  return shares;
}

/**
 * 校验政策目标权重：必须全部为非负整数，且严格合计 10_000 bp。
 */
export function validatePolicyTargets(
  targets: Readonly<Record<CategoryKey, number>>,
): void {
  let total = 0;

  for (const key of CATEGORY_KEYS) {
    const targetBp = targets[key];
    if (!isNonNegativeSafeInteger(targetBp)) {
      throw new FinanceValidationError(
        "POLICY_TARGET_INVALID",
        `政策目标 ${key} 必须为非负整数 bp，当前值：${String(targetBp)}`,
      );
    }
    total += targetBp;
  }

  if (total !== POLICY_TOTAL_BP) {
    throw new FinanceValidationError(
      "POLICY_TARGET_TOTAL_INVALID",
      `政策目标权重之和必须为 ${POLICY_TOTAL_BP} bp，当前为 ${total} bp`,
    );
  }
}

/**
 * 偏离度分级：
 * - |drift| < warnBandBp：NORMAL
 * - warnBandBp <= |drift| < rebalanceBandBp：WARNING
 * - |drift| >= rebalanceBandBp：REBALANCE_REQUIRED
 */
export function gradeDrift(
  driftBp: number,
  warnBandBp: number = DEFAULT_WARN_BAND_BP,
  rebalanceBandBp: number = DEFAULT_REBALANCE_BAND_BP,
): DriftLevel {
  const absDrift = Math.abs(driftBp);
  if (absDrift >= rebalanceBandBp) return "REBALANCE_REQUIRED";
  if (absDrift >= warnBandBp) return "WARNING";
  return "NORMAL";
}

function normalizeBuckets(
  buckets: readonly BucketInput[],
): Map<CategoryKey, NormalizedBucket> {
  const map = new Map<CategoryKey, NormalizedBucket>();

  for (const bucket of buckets) {
    const key = bucket.categoryKey as string;
    if (!(CATEGORY_KEYS as readonly string[]).includes(key)) {
      throw new FinanceValidationError(
        "BUCKET_UNKNOWN",
        `未知资产大类：${key}`,
      );
    }
    const categoryKey = key as CategoryKey;

    if (map.has(categoryKey)) {
      throw new FinanceValidationError(
        "BUCKET_DUPLICATE",
        `资产大类重复：${categoryKey}`,
      );
    }

    assertNonNegativeSafeInteger(
      bucket.currentFen,
      `buckets.${categoryKey}.currentFen`,
    );
    assertNonNegativeSafeInteger(
      bucket.targetBp,
      `buckets.${categoryKey}.targetBp`,
      "POLICY_TARGET_INVALID",
    );

    map.set(categoryKey, {
      categoryKey,
      currentFen: bucket.currentFen,
      targetBp: bucket.targetBp,
    });
  }

  const targets = {} as Record<CategoryKey, number>;
  for (const key of CATEGORY_KEYS) {
    const bucket = map.get(key);
    if (!bucket) {
      throw new FinanceValidationError(
        "BUCKET_MISSING",
        `缺少资产大类：${key}`,
      );
    }
    targets[key] = bucket.targetBp;
  }
  validatePolicyTargets(targets);

  return map;
}

function normalizeNonCashBp(weights: readonly number[]): number[] {
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight) =>
    Math.floor((weight * POLICY_TOTAL_BP) / totalWeight),
  );
  const leftover =
    POLICY_TOTAL_BP - shares.reduce((sum, share) => sum + share, 0);

  if (leftover > 0) {
    // 规范要求：等比放大后的余数 bp 补给权重最大的非现金大类；
    // 权重相同时按 CATEGORY_KEYS 顺序取第一个，保证确定性。
    let largestIndex = 0;
    for (let index = 1; index < weights.length; index += 1) {
      if (weights[index]! > weights[largestIndex]!) {
        largestIndex = index;
      }
    }
    shares[largestIndex] = shares[largestIndex]! + leftover;
  }

  return shares;
}

function buildNonCashEffectiveBp(
  buckets: Map<CategoryKey, NormalizedBucket>,
  cashOverflowStrategy: CashOverflowStrategy,
): Map<CategoryKey, number> {
  const nonCashKeys = CATEGORY_KEYS.filter((key) => key !== "cash");
  const cashTargetBp = buckets.get("cash")!.targetBp;
  const result = new Map<CategoryKey, number>();

  if (cashOverflowStrategy === "FIXED_INCOME") {
    for (const key of nonCashKeys) {
      const bucket = buckets.get(key)!;
      result.set(
        key,
        bucket.targetBp + (key === "fixed_income" ? cashTargetBp : 0),
      );
    }
    return result;
  }

  const weights = nonCashKeys.map((key) => buckets.get(key)!.targetBp);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

  if (totalWeight === 0) {
    // 极端的 100% 现金政策：货基封顶后剩余资金默认归入稳健固收，
    // 避免出现「新增资金无处可去」而破坏 sum(alloc) === contribution。
    for (const key of nonCashKeys) {
      result.set(key, key === "fixed_income" ? POLICY_TOTAL_BP : 0);
    }
    return result;
  }

  const shares = normalizeNonCashBp(weights);
  nonCashKeys.forEach((key, index) => {
    result.set(key, shares[index]!);
  });

  return result;
}

function chooseMergeTarget(
  provisional: Map<CategoryKey, number>,
  deficits: Map<CategoryKey, number>,
  tieBp: Map<CategoryKey, number>,
  excludeKey: CategoryKey,
  cashGapFen: number,
): CategoryKey | null {
  let bestKey: CategoryKey | null = null;
  let bestDeficit = -1;
  let bestBp = -1;

  for (const key of CATEGORY_KEYS) {
    if (key === excludeKey) continue;
    if ((provisional.get(key) ?? 0) <= 0) continue;

    if (key === "cash") {
      const cashHeadroom =
        cashGapFen - (provisional.get("cash") ?? 0);
      if (cashHeadroom <= 0) continue;
    }

    const deficit = deficits.get(key) ?? 0;
    const bp = tieBp.get(key) ?? 0;
    if (deficit > bestDeficit || (deficit === bestDeficit && bp > bestBp)) {
      bestKey = key;
      bestDeficit = deficit;
      bestBp = bp;
    }
  }

  return bestKey;
}

function pickTailTarget(
  nonCashKeys: readonly CategoryKey[],
  provisional: Map<CategoryKey, number>,
): CategoryKey {
  // 规范要求：10 元取整后的尾差由「最后一项」补齐。
  // 这里指 CATEGORY_KEYS 顺序中最后一个仍有非现金分配的项；
  // 若没有非现金分配（STRICT 全补应急金），尾差回补现金。
  for (let index = nonCashKeys.length - 1; index >= 0; index -= 1) {
    const key = nonCashKeys[index]!;
    if ((provisional.get(key) ?? 0) > 0) return key;
  }
  return "cash";
}

function formatFen(fen: number): string {
  const sign = fen < 0 ? "-" : "";
  const absFen = Math.abs(fen);
  const yuan = Math.floor(absFen / 100);
  const cents = String(absFen % 100).padStart(2, "0");
  return `${sign}${yuan}.${cents}`;
}



export function computeRebalance(input: RebalanceInput): RebalanceResult {
  if (!Number.isSafeInteger(input.newContributionFen)) {
    throw new FinanceValidationError(
      "AMOUNT_INVALID",
      `newContributionFen 必须为安全整数分，当前值：${String(input.newContributionFen)}`,
    );
  }
  assertNonNegativeSafeInteger(input.cashCapFen, "cashCapFen");

  const minTradeFen = input.minTradeFen ?? DEFAULT_MIN_TRADE_FEN;
  const warnBandBp = input.warnBandBp ?? DEFAULT_WARN_BAND_BP;
  const rebalanceBandBp =
    input.rebalanceBandBp ?? DEFAULT_REBALANCE_BAND_BP;

  assertNonNegativeSafeInteger(minTradeFen, "minTradeFen", "CONFIG_INVALID");
  assertNonNegativeSafeInteger(warnBandBp, "warnBandBp", "CONFIG_INVALID");
  assertNonNegativeSafeInteger(
    rebalanceBandBp,
    "rebalanceBandBp",
    "CONFIG_INVALID",
  );
  if (warnBandBp > rebalanceBandBp) {
    throw new FinanceValidationError(
      "CONFIG_INVALID",
      "warnBandBp 不能大于 rebalanceBandBp",
    );
  }
  if (
    input.emergencyMode !== "STRICT" &&
    input.emergencyMode !== "PROPORTIONAL"
  ) {
    throw new FinanceValidationError(
      "CONFIG_INVALID",
      `未知应急金模式：${String(input.emergencyMode)}`,
    );
  }
  if (
    input.cashOverflowStrategy !== "PROPORTIONAL" &&
    input.cashOverflowStrategy !== "FIXED_INCOME"
  ) {
    throw new FinanceValidationError(
      "CONFIG_INVALID",
      `未知货基溢出策略：${String(input.cashOverflowStrategy)}`,
    );
  }

  const buckets = normalizeBuckets(input.buckets);
  const cashBucket = buckets.get("cash")!;
  const nonCashKeys = CATEGORY_KEYS.filter((key) => key !== "cash");

  const contributionFen = input.newContributionFen;
  const isNoContribution = contributionFen <= 0;
  const cashGapFen = Math.max(
    0,
    input.cashCapFen - cashBucket.currentFen,
  );
  const isCashCapped = cashGapFen === 0;

  const effectiveNonCashBp = buildNonCashEffectiveBp(
    buckets,
    input.cashOverflowStrategy,
  );

  let allocCashFen = 0;
  if (!isNoContribution && cashGapFen > 0) {
    if (input.emergencyMode === "STRICT") {
      allocCashFen = Math.min(contributionFen, cashGapFen);
    } else {
      const desiredCashFen = mulDivRound(
        contributionFen,
        cashBucket.targetBp,
        POLICY_TOTAL_BP,
      );
      allocCashFen = Math.min(desiredCashFen, cashGapFen);
    }
  }

  const remFen = isNoContribution ? 0 : contributionFen - allocCashFen;
  const totalNonCashCurrentFen = nonCashKeys.reduce(
    (sum, key) => sum + buckets.get(key)!.currentFen,
    0,
  );
  const totalNonCashAfterFen = totalNonCashCurrentFen + remFen;

  const idealFen = new Map<CategoryKey, number>();
  const deficitFen = new Map<CategoryKey, number>();

  for (const key of nonCashKeys) {
    const bucket = buckets.get(key)!;
    const ideal = mulDivRound(
      totalNonCashAfterFen,
      effectiveNonCashBp.get(key) ?? 0,
      POLICY_TOTAL_BP,
    );
    idealFen.set(key, ideal);
    deficitFen.set(key, Math.max(0, ideal - bucket.currentFen));
  }

  const provisional = new Map<CategoryKey, number>();
  provisional.set("cash", allocCashFen);
  for (const key of nonCashKeys) {
    provisional.set(key, 0);
  }

  if (remFen > 0) {
    const deficitWeights = nonCashKeys.map(
      (key) => deficitFen.get(key) ?? 0,
    );
    const totalDeficit = deficitWeights.reduce(
      (sum, weight) => sum + weight,
      0,
    );
    const allocWeights =
      totalDeficit > 0
        ? deficitWeights
        : nonCashKeys.map((key) => effectiveNonCashBp.get(key) ?? 0);
    const shares = allocateInteger(remFen, allocWeights);

    nonCashKeys.forEach((key, index) => {
      provisional.set(key, shares[index]!);
    });
  }

  const mergeDeficitFen = new Map<CategoryKey, number>();
  const mergeTieBp = new Map<CategoryKey, number>();
  for (const key of CATEGORY_KEYS) {
    if (key === "cash") {
      mergeDeficitFen.set(key, cashGapFen);
      mergeTieBp.set(key, cashBucket.targetBp);
    } else {
      mergeDeficitFen.set(key, deficitFen.get(key) ?? 0);
      mergeTieBp.set(key, effectiveNonCashBp.get(key) ?? 0);
    }
  }

  // 最小交易额归并：所有大类（含现金）低于 minTradeFen 的分配，
  // 并入缺口最大的资产大类；并入现金时受 cashCapFen 封顶约束。
  let mergedSmallAllocation = false;
  for (const key of CATEGORY_KEYS) {
    const originalAlloc = provisional.get(key) ?? 0;
    if (originalAlloc <= 0 || originalAlloc >= minTradeFen) continue;

    let remaining = originalAlloc;
    while (remaining > 0) {
      const targetKey = chooseMergeTarget(
        provisional,
        mergeDeficitFen,
        mergeTieBp,
        key,
        cashGapFen,
      );
      if (!targetKey) break;

      let transferFen = remaining;
      if (targetKey === "cash") {
        const cashHeadroom = Math.max(
          0,
          cashGapFen - (provisional.get("cash") ?? 0),
        );
        transferFen = Math.min(remaining, cashHeadroom);
      }
      if (transferFen <= 0) break;

      provisional.set(
        targetKey,
        (provisional.get(targetKey) ?? 0) + transferFen,
      );
      remaining -= transferFen;
    }

    if (remaining !== originalAlloc) {
      provisional.set(key, remaining);
      mergedSmallAllocation = true;
    }
  }

  // 10 元取整，尾差并入当前分配额最大的非现金项；无非现金项时回补现金。
  const roundedAlloc = new Map<CategoryKey, number>();
  for (const key of CATEGORY_KEYS) {
    const alloc = provisional.get(key) ?? 0;
    roundedAlloc.set(
      key,
      Math.floor(alloc / ROUND_UNIT_FEN) * ROUND_UNIT_FEN,
    );
  }

  const targetTotalFen = isNoContribution ? 0 : contributionFen;
  const roundedTotalFen = CATEGORY_KEYS.reduce(
    (sum, key) => sum + (roundedAlloc.get(key) ?? 0),
    0,
  );
  const tailFen = targetTotalFen - roundedTotalFen;

  if (tailFen > 0) {
    const tailKey = pickTailTarget(nonCashKeys, provisional);
    roundedAlloc.set(
      tailKey,
      (roundedAlloc.get(tailKey) ?? 0) + tailFen,
    );
  }

  const allocatedFen = CATEGORY_KEYS.reduce(
    (sum, key) => sum + (roundedAlloc.get(key) ?? 0),
    0,
  );

  if (allocatedFen !== targetTotalFen) {
    throw new Error(
      `内部错误：分配总额 ${allocatedFen} 不等于新增投入 ${targetTotalFen}`,
    );
  }

  const totalValueAfterFen = CATEGORY_KEYS.reduce((sum, key) => {
    const bucket = buckets.get(key)!;
    return sum + bucket.currentFen + (roundedAlloc.get(key) ?? 0);
  }, 0);
  const totalNonCashValueAfterFen = nonCashKeys.reduce((sum, key) => {
    const bucket = buckets.get(key)!;
    return sum + bucket.currentFen + (roundedAlloc.get(key) ?? 0);
  }, 0);

  const items: CategoryAllocation[] = CATEGORY_KEYS.map((key) => {
    const bucket = buckets.get(key)!;
    const allocFenValue = roundedAlloc.get(key) ?? 0;
    const valueAfterFen = bucket.currentFen + allocFenValue;
    const effectiveBpValue =
      key === "cash"
        ? bucket.targetBp
        : (effectiveNonCashBp.get(key) ?? 0);

    const actualBp =
      totalValueAfterFen > 0
        ? mulDivRound(valueAfterFen, POLICY_TOTAL_BP, totalValueAfterFen)
        : 0;
    const basisBp =
      key === "cash"
        ? actualBp
        : totalNonCashValueAfterFen > 0
          ? mulDivRound(
              valueAfterFen,
              POLICY_TOTAL_BP,
              totalNonCashValueAfterFen,
            )
          : 0;
    const driftBp = basisBp - effectiveBpValue;
    const driftLevel = gradeDrift(
      driftBp,
      warnBandBp,
      rebalanceBandBp,
    );

    let action: AllocationAction = "HOLD";
    if (allocFenValue > 0) {
      action = key === "cash" ? "FILL_EMERGENCY" : "BUY";
    }

    return {
      categoryKey: key,
      currentFen: bucket.currentFen,
      targetBp: bucket.targetBp,
      effectiveBp: effectiveBpValue,
      idealFen:
        key === "cash" ? input.cashCapFen : (idealFen.get(key) ?? 0),
      deficitFen:
        key === "cash" ? cashGapFen : (deficitFen.get(key) ?? 0),
      allocFen: allocFenValue,
      valueAfterFen,
      actualBp,
      basisBp,
      driftBp,
      driftLevel,
      action,
    };
  });

  const status: AllocationStatus = isNoContribution
    ? "NO_CONTRIBUTION"
    : input.emergencyMode === "STRICT" &&
        cashGapFen > 0 &&
        allocCashFen === contributionFen
      ? "EMERGENCY_FIRST"
      : "ALLOCATED";

  const warnings: string[] = [];
  if (!isNoContribution && isCashCapped) {
    warnings.push(
      `应急金已达封顶 ${formatFen(input.cashCapFen)} 元，新增资金仅配置非现金资产。`,
    );
  } else if (!isNoContribution && cashGapFen > 0) {
    if (input.emergencyMode === "STRICT") {
      warnings.push(
        `应急金尚差 ${formatFen(cashGapFen)} 元，STRICT 模式优先补足。`,
      );
    } else {
      warnings.push(
        `应急金尚差 ${formatFen(cashGapFen)} 元，按目标比例分配 ${formatFen(allocCashFen)} 元。`,
      );
    }
  }

  for (const item of items) {
    if (item.driftLevel !== "REBALANCE_REQUIRED") continue;
    const label = CATEGORY_LABELS[item.categoryKey];
    const percent = (Math.abs(item.driftBp) / 100).toFixed(1);
    if (item.driftBp > 0) {
      if (item.allocFen > 0) {
        warnings.push(
          `${label}超配 ${percent}%，但应急金还没补满，本期仍会优先补足；请留意长期占比。`,
        );
      } else {
        warnings.push(
          `${label}超配 ${percent}%，本期不追加资金，可考虑以后再平衡。`,
        );
      }
    } else {
      warnings.push(
        `${label}低配 ${percent}%，可用后续新增资金补足。`,
      );
    }
  }

  if (mergedSmallAllocation) {
    warnings.push(
      "低于最小交易额的分配已归并到缺口最大的资产大类；并入现金时受应急金封顶约束。",
    );
  }

  return {
    status,
    newContributionFen: contributionFen,
    allocatedFen,
    cashCapFen: input.cashCapFen,
    cashGapFen,
    isCashCapped,
    items,
    warnings,
  };
}
