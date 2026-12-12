import { describe, expect, it } from "vitest";

import { FinanceValidationError } from "./errors";
import { runStressTest } from "./stress-test";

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

describe("runStressTest", () => {
  it("matches the acceptance case: equity -30% -> -1050 bp (acceptance case 8)", () => {
    const result = runStressTest([
      {
        categoryKey: "global_equity",
        currentFen: yuan(35_000),
        shockBp: -3_000,
      },
      {
        categoryKey: "fixed_income",
        currentFen: yuan(35_000),
        shockBp: 0,
      },
      { categoryKey: "gold", currentFen: yuan(15_000), shockBp: 0 },
      { categoryKey: "cash", currentFen: yuan(15_000), shockBp: 0 },
    ]);

    expect(result.totalValueFen).toBe(yuan(100_000));
    expect(result.totalImpactFen).toBe(-yuan(10_500));
    expect(result.totalDrawdownBp).toBe(-1_050);
    expect(result.items[0]).toMatchObject({
      categoryKey: "global_equity",
      impactFen: -yuan(10_500),
      valueAfterFen: yuan(24_500),
    });
  });

  it("aggregates multiple shocks and rounds once at the portfolio level", () => {
    const result = runStressTest([
      {
        categoryKey: "global_equity",
        currentFen: yuan(35_000),
        shockBp: -3_000,
      },
      {
        categoryKey: "gold",
        currentFen: yuan(15_000),
        shockBp: -1_500,
      },
      {
        categoryKey: "fixed_income",
        currentFen: yuan(35_000),
        shockBp: -300,
      },
      { categoryKey: "cash", currentFen: yuan(15_000), shockBp: 0 },
    ]);

    expect(result.totalImpactFen).toBe(-yuan(13_800));
    expect(result.totalDrawdownBp).toBe(-1_380);
  });

  it("returns zeros for an empty portfolio", () => {
    expect(runStressTest([])).toEqual({
      totalValueFen: 0,
      totalImpactFen: 0,
      totalDrawdownBp: 0,
      items: [],
    });
  });

  it("rejects invalid buckets and shocks", () => {
    expectFinanceError(
      () =>
        runStressTest([
          { categoryKey: "cash", currentFen: -1, shockBp: 0 },
        ]),
      "AMOUNT_INVALID",
    );
    expectFinanceError(
      () =>
        runStressTest([
          { categoryKey: "cash", currentFen: 100, shockBp: 10_001 },
        ]),
      "CONFIG_INVALID",
    );
    expectFinanceError(
      () =>
        runStressTest([
          { categoryKey: "cash", currentFen: 100, shockBp: -10_001 },
        ]),
      "CONFIG_INVALID",
    );
    expectFinanceError(
      () =>
        runStressTest([
          { categoryKey: " ", currentFen: 100, shockBp: 0 },
        ]),
      "CONFIG_INVALID",
    );
  });
});
