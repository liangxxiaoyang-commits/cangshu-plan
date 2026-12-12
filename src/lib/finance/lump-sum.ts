import { FinanceValidationError } from "./errors";

export const MAX_LUMP_SUM_MONTHS = 120;

export interface LumpSumPlan {
  lumpSumFen: number;
  months: number;
  /** 除第 1 个月外，其余月份每月的计划金额 */
  perMonthFen: number;
  /** 第 1 个月金额（含全部尾差） */
  firstMonthFen: number;
  /** 长度等于 months，sum 严格等于 lumpSumFen */
  allocationsFen: number[];
}

/**
 * 年终奖/大额资金分批建仓：
 * perMonthFen = floor(lumpSumFen / months)，尾差合并入第 1 个月。
 */
export function planLumpSum(
  lumpSumFen: number,
  months: number,
): LumpSumPlan {
  if (!Number.isSafeInteger(lumpSumFen) || lumpSumFen < 0) {
    throw new FinanceValidationError(
      "AMOUNT_INVALID",
      `lumpSumFen 必须为非负安全整数分，当前值：${String(lumpSumFen)}`,
    );
  }
  if (
    !Number.isSafeInteger(months) ||
    months < 1 ||
    months > MAX_LUMP_SUM_MONTHS
  ) {
    throw new FinanceValidationError(
      "CONFIG_INVALID",
      `months 必须为 1~${MAX_LUMP_SUM_MONTHS} 的整数，当前值：${String(months)}`,
    );
  }

  const perMonthFen = Math.floor(lumpSumFen / months);
  const remainderFen = lumpSumFen - perMonthFen * months;
  const firstMonthFen = perMonthFen + remainderFen;
  const allocationsFen = [
    firstMonthFen,
    ...Array.from({ length: months - 1 }, () => perMonthFen),
  ];

  return {
    lumpSumFen,
    months,
    perMonthFen,
    firstMonthFen,
    allocationsFen,
  };
}
