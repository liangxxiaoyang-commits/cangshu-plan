import { FinanceValidationError } from "./errors";

export const HOUR_MS = 60 * 60 * 1_000;
export const FX_STALE_HOURS = 48;
export const QDII_STALE_HOURS = 72;

function parseDate(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * 判断行情/汇率是否过期。
 *
 * - now 非法：抛出 DATE_INVALID（开发者错误）；
 * - asof 为空或非法：视为过期（前端降级提示，不崩溃）；
 * - 恰好等于阈值：不算过期（规范要求“超过”）；
 * - asof 在未来：不算过期。
 */
export function isStale(
  now: Date | string,
  asof: Date | string | null | undefined,
  maxAgeHours: number,
): boolean {
  if (!Number.isFinite(maxAgeHours) || maxAgeHours < 0) {
    throw new FinanceValidationError(
      "CONFIG_INVALID",
      `maxAgeHours 必须为非负有限数，当前值：${String(maxAgeHours)}`,
    );
  }

  const nowDate = parseDate(now);
  if (!nowDate) {
    throw new FinanceValidationError(
      "DATE_INVALID",
      "now 不是合法时间",
    );
  }

  if (asof === null || asof === undefined) return true;

  const asofDate = parseDate(asof);
  if (!asofDate) return true;

  return nowDate.getTime() - asofDate.getTime() > maxAgeHours * HOUR_MS;
}

/** 汇率超过 48 小时未更新即过期。 */
export function isFxStale(
  now: Date | string,
  fxAsof: Date | string | null | undefined,
): boolean {
  return isStale(now, fxAsof, FX_STALE_HOURS);
}

/** QDII 行情超过 72 小时未更新即过期。 */
export function isQdiiStale(
  now: Date | string,
  qdiiAsof: Date | string | null | undefined,
): boolean {
  return isStale(now, qdiiAsof, QDII_STALE_HOURS);
}
