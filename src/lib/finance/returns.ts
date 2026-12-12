import { FinanceValidationError } from "./errors";

export const RETURN_BP_SCALE = 10_000;

export interface MonthlyValuePoint {
  totalValueFen: number;
  newContributionFen: number;
}

export interface MonthlyReturnPoint extends MonthlyValuePoint {
  /** 从 0 开始的月份序号 */
  monthIndex: number;
  profitFen: number;
  returnBp: number;
  cumCostFen: number;
}

function assertNonNegativeSafeInteger(
  value: number,
  field: string,
): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new FinanceValidationError(
      "AMOUNT_INVALID",
      `${field} 必须为非负安全整数分，当前值：${String(value)}`,
    );
  }
}

/**
 * Modified Dietz 简化版逐月收益率。
 *
 * profitFen_t = totalValueFen_t - totalValueFen_(t-1) - newContributionFen_t
 * denomFen_t  = totalValueFen_(t-1) + round(newContributionFen_t / 2)
 * returnBp_t  = denomFen_t > 0 ? round(profitFen_t * 10_000 / denomFen_t) : 0
 */
export function computeModifiedDietzSeries(
  points: readonly MonthlyValuePoint[],
): MonthlyReturnPoint[] {
  let previousValueFen = 0;
  let cumulativeCostFen = 0;

  return points.map((point, monthIndex) => {
    assertNonNegativeSafeInteger(
      point.totalValueFen,
      `points[${monthIndex}].totalValueFen`,
    );
    assertNonNegativeSafeInteger(
      point.newContributionFen,
      `points[${monthIndex}].newContributionFen`,
    );

    const profitFen =
      point.totalValueFen -
      previousValueFen -
      point.newContributionFen;
    // 非负整数的 Math.round(n / 2)，避免浮点数参与金额累加。
    const halfContributionFen = Math.floor(
      (point.newContributionFen + 1) / 2,
    );
    const denominatorFen = previousValueFen + halfContributionFen;
    const returnBp =
      denominatorFen > 0
        ? Math.round((profitFen * RETURN_BP_SCALE) / denominatorFen)
        : 0;

    cumulativeCostFen += point.newContributionFen;

    const result: MonthlyReturnPoint = {
      monthIndex,
      totalValueFen: point.totalValueFen,
      newContributionFen: point.newContributionFen,
      profitFen,
      returnBp,
      cumCostFen: cumulativeCostFen,
    };

    previousValueFen = point.totalValueFen;
    return result;
  });
}
