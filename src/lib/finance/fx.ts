import { FinanceValidationError } from "./errors";

/** 汇率缩放：1 美元 = 7.2500 元存为 72_500。 */
export const FX_SCALE = 10_000;

export const CURRENCIES = ["CNY", "USD", "HKD"] as const;

export type Currency = (typeof CURRENCIES)[number];

/** 各币种对 CNY 的缩放汇率；CNY 必须为 10_000。 */
export type FxRates = Readonly<Record<Currency, number>>;

/**
 * 将外币金额折算为人民币分。
 *
 * amountCNYFen = Math.round(originalAmountFen * rateScaled / 10_000)
 */
export function convertToCnyFen(
  originalAmountFen: number,
  currency: Currency,
  rates: FxRates,
): number {
  if (
    !Number.isSafeInteger(originalAmountFen) ||
    originalAmountFen < 0
  ) {
    throw new FinanceValidationError(
      "AMOUNT_INVALID",
      `originalAmountFen 必须为非负安全整数分，当前值：${String(originalAmountFen)}`,
    );
  }

  if (!(CURRENCIES as readonly string[]).includes(currency)) {
    throw new FinanceValidationError(
      "CONFIG_INVALID",
      `不支持的币种：${String(currency)}`,
    );
  }

  const rateScaled = rates[currency];
  if (!Number.isSafeInteger(rateScaled) || rateScaled <= 0) {
    throw new FinanceValidationError(
      "FX_RATE_INVALID",
      `${currency} 汇率必须为正整数缩放值，当前值：${String(rateScaled)}`,
    );
  }

  if (currency === "CNY" && rateScaled !== FX_SCALE) {
    throw new FinanceValidationError(
      "FX_RATE_INVALID",
      `CNY 汇率必须为 ${FX_SCALE}，当前值：${rateScaled}`,
    );
  }

  return Math.round((originalAmountFen * rateScaled) / FX_SCALE);
}
