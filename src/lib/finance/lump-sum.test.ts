import { describe, expect, it } from "vitest";

import { FinanceValidationError } from "./errors";
import { MAX_LUMP_SUM_MONTHS, planLumpSum } from "./lump-sum";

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

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

describe("planLumpSum", () => {
  it("puts the remainder into the first month (acceptance case 8)", () => {
    const plan = planLumpSum(yuan(50_000), 3);

    expect(plan.perMonthFen).toBe(1_666_666);
    expect(plan.firstMonthFen).toBe(1_666_668);
    expect(plan.allocationsFen).toEqual([
      1_666_668,
      1_666_666,
      1_666_666,
    ]);
    expect(sum(plan.allocationsFen)).toBe(yuan(50_000));
  });

  it("handles one month and zero amounts", () => {
    expect(planLumpSum(yuan(5_000), 1).allocationsFen).toEqual([
      yuan(5_000),
    ]);

    const zeroPlan = planLumpSum(0, 3);
    expect(zeroPlan.allocationsFen).toEqual([0, 0, 0]);
    expect(sum(zeroPlan.allocationsFen)).toBe(0);
  });

  it("keeps the exact total when months exceed the amount in fen", () => {
    const plan = planLumpSum(100, 6);

    expect(plan.perMonthFen).toBe(16);
    expect(plan.firstMonthFen).toBe(20);
    expect(plan.allocationsFen).toEqual([20, 16, 16, 16, 16, 16]);
    expect(sum(plan.allocationsFen)).toBe(100);
  });

  it("always preserves the total for valid inputs", () => {
    for (const months of [1, 3, 6, 12]) {
      const plan = planLumpSum(yuan(123_456), months);
      expect(plan.allocationsFen).toHaveLength(months);
      expect(sum(plan.allocationsFen)).toBe(yuan(123_456));
    }
  });

  it("rejects invalid amounts and month counts", () => {
    expectFinanceError(() => planLumpSum(-1, 3), "AMOUNT_INVALID");
    expectFinanceError(() => planLumpSum(1.5, 3), "AMOUNT_INVALID");
    expectFinanceError(() => planLumpSum(100, 0), "CONFIG_INVALID");
    expectFinanceError(
      () => planLumpSum(100, MAX_LUMP_SUM_MONTHS + 1),
      "CONFIG_INVALID",
    );
    expectFinanceError(() => planLumpSum(100, 1.5), "CONFIG_INVALID");
  });
});
