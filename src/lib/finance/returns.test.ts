import { describe, expect, it } from "vitest";

import { FinanceValidationError } from "./errors";
import { computeModifiedDietzSeries } from "./returns";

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

describe("computeModifiedDietzSeries", () => {
  it("computes profit, return, and cumulative cost per month", () => {
    const series = computeModifiedDietzSeries([
      { totalValueFen: yuan(100_000), newContributionFen: yuan(100_000) },
      { totalValueFen: yuan(115_000), newContributionFen: yuan(10_000) },
      { totalValueFen: yuan(110_000), newContributionFen: 0 },
    ]);

    expect(series).toHaveLength(3);

    expect(series[0]).toMatchObject({
      monthIndex: 0,
      profitFen: 0,
      returnBp: 0,
      cumCostFen: yuan(100_000),
    });

    expect(series[1]).toMatchObject({
      monthIndex: 1,
      profitFen: yuan(5_000),
      returnBp: 476,
      cumCostFen: yuan(110_000),
    });

    expect(series[2]).toMatchObject({
      monthIndex: 2,
      profitFen: -yuan(5_000),
      returnBp: -435,
      cumCostFen: yuan(110_000),
    });
  });

  it("returns an empty series for empty input", () => {
    expect(computeModifiedDietzSeries([])).toEqual([]);
  });

  it("returns 0 bp when the denominator is zero", () => {
    const [point] = computeModifiedDietzSeries([
      { totalValueFen: 0, newContributionFen: 0 },
    ]);

    expect(point).toMatchObject({
      profitFen: 0,
      returnBp: 0,
      cumCostFen: 0,
    });
  });

  it("supports a first month that starts from zero", () => {
    const [point] = computeModifiedDietzSeries([
      { totalValueFen: yuan(5_000), newContributionFen: yuan(5_000) },
    ]);

    expect(point).toMatchObject({
      profitFen: 0,
      returnBp: 0,
      cumCostFen: yuan(5_000),
    });
  });

  it("rejects negative or fractional amounts", () => {
    expectFinanceError(
      () =>
        computeModifiedDietzSeries([
          { totalValueFen: -1, newContributionFen: 0 },
        ]),
      "AMOUNT_INVALID",
    );
    expectFinanceError(
      () =>
        computeModifiedDietzSeries([
          { totalValueFen: 100, newContributionFen: 1.5 },
        ]),
      "AMOUNT_INVALID",
    );
  });
});
