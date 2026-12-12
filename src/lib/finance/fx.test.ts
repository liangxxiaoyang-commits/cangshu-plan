import { describe, expect, it } from "vitest";

import { FinanceValidationError } from "./errors";
import {
  FX_SCALE,
  convertToCnyFen,
  type FxRates,
} from "./fx";
import {
  FX_STALE_HOURS,
  HOUR_MS,
  QDII_STALE_HOURS,
  isFxStale,
  isQdiiStale,
  isStale,
} from "./staleness";

const RATES: FxRates = {
  CNY: 10_000,
  USD: 72_500,
  HKD: 9_300,
};

const yuan = (value: number) => value * 100;

function expectFinanceError(
  action: () => unknown,
  code: FinanceValidationError["code"],
) {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(FinanceValidationError);
    expect((error as FinanceValidationError).code).toBe(code);
    return;
  }
  throw new Error(`expected FinanceValidationError with code ${code}`);
}

describe("convertToCnyFen", () => {
  it("keeps CNY amounts unchanged", () => {
    expect(convertToCnyFen(yuan(100), "CNY", RATES)).toBe(yuan(100));
    expect(convertToCnyFen(0, "CNY", RATES)).toBe(0);
  });

  it("converts USD and HKD with scaled integer rates", () => {
    // 100 USD = 10_000 美分 -> 72_500 分 = 725.00 元
    expect(convertToCnyFen(yuan(100), "USD", RATES)).toBe(yuan(725));
    // 100 HKD = 10_000 港分 -> 9_300 分 = 93.00 元
    expect(convertToCnyFen(yuan(100), "HKD", RATES)).toBe(yuan(93));
  });

  it("rounds half up to the nearest fen", () => {
    // 1 美分 * 7.2500 = 7.25 分 -> 7 分
    expect(convertToCnyFen(1, "USD", RATES)).toBe(7);
  });

  it("rejects invalid amounts, currencies, and rates", () => {
    expectFinanceError(
      () => convertToCnyFen(-1, "CNY", RATES),
      "AMOUNT_INVALID",
    );
    expectFinanceError(
      () => convertToCnyFen(1.5, "CNY", RATES),
      "AMOUNT_INVALID",
    );
    expectFinanceError(
      () => convertToCnyFen(100, "EUR" as "USD", RATES),
      "CONFIG_INVALID",
    );
    expectFinanceError(
      () =>
        convertToCnyFen(100, "USD", {
          ...RATES,
          USD: 0,
        }),
      "FX_RATE_INVALID",
    );
    expectFinanceError(
      () =>
        convertToCnyFen(100, "USD", {
          ...RATES,
          USD: 1.5,
        }),
      "FX_RATE_INVALID",
    );
    expectFinanceError(
      () =>
        convertToCnyFen(100, "CNY", {
          ...RATES,
          CNY: 9_999,
        }),
      "FX_RATE_INVALID",
    );
  });

  it("uses 10_000 as the scaling factor", () => {
    expect(FX_SCALE).toBe(10_000);
  });
});

describe("staleness", () => {
  const now = new Date("2026-12-12T12:00:00.000Z");
  const hoursAgo = (hours: number) =>
    new Date(now.getTime() - hours * HOUR_MS);

  it("uses the documented 48h / 72h thresholds (acceptance case 7)", () => {
    expect(FX_STALE_HOURS).toBe(48);
    expect(QDII_STALE_HOURS).toBe(72);

    expect(isFxStale(now, hoursAgo(47))).toBe(false);
    expect(isFxStale(now, hoursAgo(48))).toBe(false);
    expect(isFxStale(now, hoursAgo(48 + 1 / HOUR_MS))).toBe(true);

    expect(isQdiiStale(now, hoursAgo(71))).toBe(false);
    expect(isQdiiStale(now, hoursAgo(72))).toBe(false);
    expect(isQdiiStale(now, hoursAgo(72 + 1 / HOUR_MS))).toBe(true);
  });

  it("treats missing or invalid asof as stale", () => {
    expect(isFxStale(now, null)).toBe(true);
    expect(isFxStale(now, undefined)).toBe(true);
    expect(isQdiiStale(now, "not-a-date")).toBe(true);
  });

  it("treats a future asof as not stale", () => {
    expect(isFxStale(now, hoursAgo(-1))).toBe(false);
  });

  it("rejects an invalid now or maxAgeHours", () => {
    expectFinanceError(
      () => isStale("not-a-date", now, 48),
      "DATE_INVALID",
    );
    expectFinanceError(
      () => isStale(now, now, -1),
      "CONFIG_INVALID",
    );
  });
});
