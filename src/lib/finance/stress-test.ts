import { FinanceValidationError } from "./errors";

export const STRESS_BP_SCALE = 10_000;
export const MAX_SHOCK_BP = 10_000;

export interface StressBucketInput {
  categoryKey: string;
  currentFen: number;
  /** 假设涨跌幅，单位 bp；-3000 = -30% */
  shockBp: number;
}

export interface StressBucketResult extends StressBucketInput {
  impactFen: number;
  valueAfterFen: number;
}

export interface StressTestResult {
  totalValueFen: number;
  totalImpactFen: number;
  totalDrawdownBp: number;
  items: StressBucketResult[];
}

/**
 * 市场大跌压力测试：
 * impactFen_i = round(currentFen_i * shockBp_i / 10_000)
 * totalDrawdownBp = totalValueFen > 0
 *   ? round(totalImpactFen * 10_000 / totalValueFen)
 *   : 0
 */
export function runStressTest(
  buckets: readonly StressBucketInput[],
): StressTestResult {
  let totalValueFen = 0;

  const items = buckets.map((bucket, index) => {
    if (
      typeof bucket.categoryKey !== "string" ||
      bucket.categoryKey.trim().length === 0
    ) {
      throw new FinanceValidationError(
        "CONFIG_INVALID",
        `buckets[${index}].categoryKey 不能为空`,
      );
    }
    if (
      !Number.isSafeInteger(bucket.currentFen) ||
      bucket.currentFen < 0
    ) {
      throw new FinanceValidationError(
        "AMOUNT_INVALID",
        `buckets[${index}].currentFen 必须为非负安全整数分`,
      );
    }
    if (
      !Number.isSafeInteger(bucket.shockBp) ||
      bucket.shockBp < -MAX_SHOCK_BP ||
      bucket.shockBp > MAX_SHOCK_BP
    ) {
      throw new FinanceValidationError(
        "CONFIG_INVALID",
        `buckets[${index}].shockBp 必须在 -${MAX_SHOCK_BP} 到 ${MAX_SHOCK_BP} bp 之间`,
      );
    }

    totalValueFen += bucket.currentFen;
    const impactFen = Math.round(
      (bucket.currentFen * bucket.shockBp) / STRESS_BP_SCALE,
    );

    return {
      ...bucket,
      impactFen,
      valueAfterFen: bucket.currentFen + impactFen,
    };
  });

  const totalImpactFen = items.reduce(
    (sum, item) => sum + item.impactFen,
    0,
  );
  const totalDrawdownBp =
    totalValueFen > 0
      ? Math.round(
          (totalImpactFen * STRESS_BP_SCALE) / totalValueFen,
        )
      : 0;

  return {
    totalValueFen,
    totalImpactFen,
    totalDrawdownBp,
    items,
  };
}
