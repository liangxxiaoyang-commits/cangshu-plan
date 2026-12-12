import { describe, expect, it } from "vitest";

import { buildRecommendationDigest } from "./digest";
import {
  CATEGORY_KEYS,
  DEFAULT_MIN_TRADE_FEN,
  FinanceValidationError,
  computeRebalance,
  gradeDrift,
  validatePolicyTargets,
  type BucketInput,
  type CategoryKey,
  type RebalanceInput,
} from "./rebalance";

const TARGETS: Record<CategoryKey, number> = {
  cash: 1_500,
  fixed_income: 3_500,
  global_equity: 3_500,
  gold: 1_500,
};

const yuan = (value: number) => value * 100;

function makeBuckets(
  values: Record<CategoryKey, number>,
): BucketInput[] {
  return CATEGORY_KEYS.map((categoryKey) => ({
    categoryKey,
    currentFen: values[categoryKey],
    targetBp: TARGETS[categoryKey],
  }));
}

function makeInput(
  values: Record<CategoryKey, number>,
  overrides: Partial<RebalanceInput> = {},
): RebalanceInput {
  return {
    buckets: makeBuckets(values),
    cashCapFen: yuan(30_000),
    emergencyMode: "PROPORTIONAL",
    cashOverflowStrategy: "PROPORTIONAL",
    newContributionFen: yuan(5_000),
    ...overrides,
  };
}

function item(result: ReturnType<typeof computeRebalance>, key: CategoryKey) {
  const found = result.items.find((entry) => entry.categoryKey === key);
  if (!found) throw new Error(`missing category: ${key}`);
  return found;
}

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

describe("validatePolicyTargets", () => {
  it("accepts weights that sum to exactly 10_000 bp", () => {
    expect(() => validatePolicyTargets(TARGETS)).not.toThrow();
  });

  it("rejects 9_900 bp (acceptance case 1)", () => {
    expectFinanceError(
      () => validatePolicyTargets({ ...TARGETS, cash: 1_400 }),
      "POLICY_TARGET_TOTAL_INVALID",
    );
  });

  it("rejects non-integer or negative weights", () => {
    expectFinanceError(
      () => validatePolicyTargets({ ...TARGETS, cash: 1_500.5 }),
      "POLICY_TARGET_INVALID",
    );
    expectFinanceError(
      () => validatePolicyTargets({ ...TARGETS, cash: -1_500 }),
      "POLICY_TARGET_INVALID",
    );
  });
});

describe("gradeDrift", () => {
  it("uses the documented 500 / 1000 bp boundaries", () => {
    expect(gradeDrift(499)).toBe("NORMAL");
    expect(gradeDrift(500)).toBe("WARNING");
    expect(gradeDrift(999)).toBe("WARNING");
    expect(gradeDrift(1_000)).toBe("REBALANCE_REQUIRED");
    expect(gradeDrift(-1_200)).toBe("REBALANCE_REQUIRED");
  });
});

describe("computeRebalance", () => {
  it("STRICT mode sends the whole contribution to cash (acceptance case 2)", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(20_000),
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        { cashCapFen: yuan(30_000), emergencyMode: "STRICT" },
      ),
    );

    expect(result.status).toBe("EMERGENCY_FIRST");
    expect(result.allocatedFen).toBe(yuan(5_000));
    expect(item(result, "cash").allocFen).toBe(yuan(5_000));

    for (const key of CATEGORY_KEYS.filter((key) => key !== "cash")) {
      expect(item(result, key).allocFen).toBe(0);
    }
  });

  it("caps cash at the remaining gap and overflows the rest (acceptance case 3)", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(29_500),
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        { cashCapFen: yuan(30_000) },
      ),
    );

    expect(result.cashGapFen).toBe(yuan(500));
    expect(result.isCashCapped).toBe(false);
    expect(result.status).toBe("ALLOCATED");
    expect(item(result, "cash").allocFen).toBe(yuan(500));

    const nonCashTotal = CATEGORY_KEYS.filter((key) => key !== "cash").reduce(
      (sum, key) => sum + item(result, key).allocFen,
      0,
    );
    expect(nonCashTotal).toBe(yuan(4_500));
    expect(result.allocatedFen).toBe(yuan(5_000));
  });

  it("normalizes non-cash effective weights to exactly 10_000 bp", () => {
    const result = computeRebalance(
      makeInput({
        cash: yuan(15_000),
        fixed_income: yuan(29_000),
        global_equity: yuan(41_000),
        gold: yuan(15_000),
      }),
    );

    const nonCashEffectiveBp = result.items
      .filter((entry) => entry.categoryKey !== "cash")
      .reduce((sum, entry) => sum + entry.effectiveBp, 0);

    expect(nonCashEffectiveBp).toBe(10_000);
    // 余数 bp 按规范补给权重最大的非现金大类（债券/权益同为 3500，取前者）。
    expect(item(result, "fixed_income").effectiveBp).toBe(4_119);
  });

  it("computes non-cash drift against normalized non-cash weights", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: yuan(29_000),
          global_equity: yuan(41_000),
          gold: yuan(15_000),
        },
        { cashCapFen: yuan(15_000) },
      ),
    );

    const nonCash = result.items.filter(
      (entry) => entry.categoryKey !== "cash",
    );
    expect(
      nonCash.reduce((sum, entry) => sum + entry.effectiveBp, 0),
    ).toBe(10_000);
    expect(
      Math.abs(
        nonCash.reduce((sum, entry) => sum + entry.driftBp, 0),
      ),
    ).toBeLessThanOrEqual(2);

    const equity = item(result, "global_equity");
    expect(equity.basisBp).toBe(4_556);
    expect(equity.driftBp).toBe(439);
    // actualBp 仍保留总资产占比，供环形图/占比展示使用。
    expect(equity.actualBp).toBe(3_905);
  });

  it("buys only underweight non-cash categories (acceptance case 4)", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: yuan(29_000),
          global_equity: yuan(41_000),
          gold: yuan(15_000),
        },
        { cashCapFen: yuan(15_000) },
      ),
    );

    expect(result.isCashCapped).toBe(true);
    expect(item(result, "fixed_income").allocFen).toBeGreaterThan(0);
    expect(item(result, "global_equity").allocFen).toBe(0);
    expect(item(result, "global_equity").action).toBe("HOLD");
    expect(result.allocatedFen).toBe(yuan(5_000));
  });

  it("flags severe overweight after allocation (acceptance case 5)", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: yuan(22_147),
          global_equity: yuan(47_853),
          gold: yuan(15_000),
        },
        { cashCapFen: yuan(15_000) },
      ),
    );

    const equity = item(result, "global_equity");
    expect(equity.allocFen).toBe(0);
    expect(equity.action).toBe("HOLD");
    expect(equity.basisBp).toBe(5_317);
    expect(equity.actualBp).toBe(4_557);
    expect(equity.driftBp).toBe(1_200);
    expect(equity.driftLevel).toBe("REBALANCE_REQUIRED");
    expect(
      result.warnings.some(
        (warning) => warning.includes("全球权益") && warning.includes("超配"),
      ),
    ).toBe(true);
  });

  it("returns NO_CONTRIBUTION for zero contribution and still reports drift", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: yuan(29_000),
          global_equity: yuan(41_000),
          gold: yuan(15_000),
        },
        { cashCapFen: yuan(15_000), newContributionFen: 0 },
      ),
    );

    expect(result.status).toBe("NO_CONTRIBUTION");
    expect(result.allocatedFen).toBe(0);
    expect(result.items.every((entry) => entry.allocFen === 0)).toBe(true);
    expect(item(result, "global_equity").driftBp).toBe(707);
  });

  it("treats negative contribution as NO_CONTRIBUTION", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: 0,
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        { newContributionFen: -100 },
      ),
    );

    expect(result.status).toBe("NO_CONTRIBUTION");
    expect(result.allocatedFen).toBe(0);
  });

  it("allocates an empty portfolio by target weights in PROPORTIONAL mode", () => {
    const result = computeRebalance(
      makeInput({
        cash: 0,
        fixed_income: 0,
        global_equity: 0,
        gold: 0,
      }),
    );

    expect(result.allocatedFen).toBe(yuan(5_000));
    expect(item(result, "cash").allocFen).toBe(yuan(750));
    expect(result.items.every((entry) => entry.allocFen >= 0)).toBe(true);
  });

  it("STRICT mode fills an empty portfolio with cash first", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: 0,
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        { cashCapFen: yuan(30_000), emergencyMode: "STRICT" },
      ),
    );

    expect(result.status).toBe("EMERGENCY_FIRST");
    expect(item(result, "cash").allocFen).toBe(yuan(5_000));
  });

  it("uses FIXED_INCOME overflow strategy when cash is capped", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        {
          cashCapFen: yuan(15_000),
          cashOverflowStrategy: "FIXED_INCOME",
        },
      ),
    );

    expect(item(result, "fixed_income").allocFen).toBe(yuan(2_500));
    expect(item(result, "global_equity").allocFen).toBe(yuan(1_750));
    expect(item(result, "gold").allocFen).toBe(yuan(750));
    expect(result.allocatedFen).toBe(yuan(5_000));
  });

  it("falls back to fixed income when the policy is 100% cash", () => {
    const result = computeRebalance({
      buckets: CATEGORY_KEYS.map((categoryKey) => ({
        categoryKey,
        currentFen: 0,
        targetBp: categoryKey === "cash" ? 10_000 : 0,
      })),
      cashCapFen: 0,
      emergencyMode: "PROPORTIONAL",
      cashOverflowStrategy: "PROPORTIONAL",
      newContributionFen: yuan(5_000),
    });

    expect(item(result, "fixed_income").allocFen).toBe(yuan(5_000));
    expect(result.allocatedFen).toBe(yuan(5_000));
  });

  it("rounds to 10 yuan and keeps the total exact", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        {
          cashCapFen: yuan(15_000),
          cashOverflowStrategy: "FIXED_INCOME",
          newContributionFen: 123_456,
        },
      ),
    );

    expect(result.allocatedFen).toBe(123_456);

    const positive = result.items.filter((entry) => entry.allocFen > 0);
    expect(positive.length).toBeGreaterThan(0);
    expect(
      positive.every((entry) => entry.allocFen >= DEFAULT_MIN_TRADE_FEN),
    ).toBe(true);

    const notRounded = positive.filter(
      (entry) => entry.allocFen % 1_000 !== 0,
    );
    expect(notRounded.length).toBe(1);
    // 尾差按规范补到「最后一项」；items 按 CATEGORY_KEYS 顺序输出。
    expect(notRounded[0]!.categoryKey).toBe(
      positive[positive.length - 1]!.categoryKey,
    );
  });

  it("keeps the exact total when only cash receives money", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: 0,
          fixed_income: 0,
          global_equity: 0,
          gold: 0,
        },
        {
          cashCapFen: yuan(30_000),
          emergencyMode: "STRICT",
          newContributionFen: 123_456,
        },
      ),
    );

    expect(result.status).toBe("EMERGENCY_FIRST");
    expect(item(result, "cash").allocFen).toBe(123_456);
    expect(result.allocatedFen).toBe(123_456);
  });

  it("merges allocations below minTradeFen into the largest gap", () => {
    const result = computeRebalance(
      makeInput(
        {
          cash: yuan(15_000),
          fixed_income: yuan(29_000),
          global_equity: yuan(41_000),
          gold: yuan(15_000),
        },
        { cashCapFen: yuan(15_000), minTradeFen: yuan(1_000) },
      ),
    );

    expect(item(result, "gold").allocFen).toBe(0);
    expect(item(result, "fixed_income").allocFen).toBe(yuan(5_000));
    expect(
      result.warnings.some((warning) => warning.includes("最小交易额")),
    ).toBe(true);
  });

  it("merges small allocations into cash without exceeding the cash cap", () => {
    const customTargets: Record<CategoryKey, number> = {
      cash: 3_000,
      fixed_income: 3_500,
      global_equity: 3_000,
      gold: 500,
    };
    const result = computeRebalance({
      buckets: CATEGORY_KEYS.map((categoryKey) => ({
        categoryKey,
        currentFen: 0,
        targetBp: customTargets[categoryKey],
      })),
      cashCapFen: yuan(3_000),
      emergencyMode: "PROPORTIONAL",
      cashOverflowStrategy: "PROPORTIONAL",
      newContributionFen: yuan(1_000),
      minTradeFen: yuan(250),
    });

    expect(item(result, "gold").allocFen).toBe(0);
    expect(item(result, "cash").allocFen).toBeGreaterThan(yuan(300));
    expect(item(result, "cash").allocFen).toBeLessThanOrEqual(
      yuan(3_000),
    );
    expect(result.allocatedFen).toBe(yuan(1_000));
    expect(
      result.warnings.some((warning) => warning.includes("应急金封顶")),
    ).toBe(true);
  });

  it("is deterministic for identical inputs", () => {
    const input = makeInput({
      cash: yuan(15_000),
      fixed_income: yuan(29_000),
      global_equity: yuan(41_000),
      gold: yuan(15_000),
    });

    expect(computeRebalance(input)).toEqual(computeRebalance(input));
  });

  it("rejects missing, duplicate, or unknown buckets", () => {
    const input = makeInput({
      cash: 0,
      fixed_income: 0,
      global_equity: 0,
      gold: 0,
    });

    expectFinanceError(
      () =>
        computeRebalance({
          ...input,
          buckets: input.buckets.slice(0, 3),
        }),
      "BUCKET_MISSING",
    );

    expectFinanceError(
      () =>
        computeRebalance({
          ...input,
          buckets: [...input.buckets, input.buckets[0]!],
        }),
      "BUCKET_DUPLICATE",
    );

    expectFinanceError(
      () =>
        computeRebalance({
          ...input,
          buckets: [
            ...input.buckets.slice(0, 3),
            {
              categoryKey: "bond" as CategoryKey,
              currentFen: 0,
              targetBp: 1_500,
            },
          ],
        }),
      "BUCKET_UNKNOWN",
    );
  });

  it("rejects invalid amounts and config", () => {
    const input = makeInput({
      cash: 0,
      fixed_income: 0,
      global_equity: 0,
      gold: 0,
    });

    expectFinanceError(
      () => computeRebalance({ ...input, newContributionFen: 1.5 }),
      "AMOUNT_INVALID",
    );
    expectFinanceError(
      () => computeRebalance({ ...input, cashCapFen: -1 }),
      "AMOUNT_INVALID",
    );
    expectFinanceError(
      () =>
        computeRebalance({
          ...input,
          warnBandBp: 1_500,
          rebalanceBandBp: 1_000,
        }),
      "CONFIG_INVALID",
    );
    expectFinanceError(
      () =>
        computeRebalance({
          ...input,
          emergencyMode: "UNKNOWN" as RebalanceInput["emergencyMode"],
        }),
      "CONFIG_INVALID",
    );
  });
});

describe("buildRecommendationDigest", () => {
  const buckets = makeBuckets({
    cash: yuan(15_000),
    fixed_income: yuan(29_000),
    global_equity: yuan(41_000),
    gold: yuan(15_000),
  });
  const base = {
    monthKey: "2026-12",
    policyVersionId: "pv_1",
    newContributionFen: yuan(5_000),
    fxAsof: new Date("2026-12-12T00:00:00.000Z"),
    buckets,
  };

  it("returns a stable 64-char sha256 hex digest", () => {
    const digest = buildRecommendationDigest(base);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(buildRecommendationDigest(base)).toBe(digest);
  });

  it("is insensitive to bucket order (acceptance case 6)", () => {
    const reordered = {
      ...base,
      buckets: [...buckets].reverse(),
    };
    expect(buildRecommendationDigest(reordered)).toBe(
      buildRecommendationDigest(base),
    );
  });

  it("changes when contribution, fx timestamp, or values change", () => {
    const digest = buildRecommendationDigest(base);

    expect(
      buildRecommendationDigest({
        ...base,
        newContributionFen: yuan(5_001),
      }),
    ).not.toBe(digest);

    expect(
      buildRecommendationDigest({
        ...base,
        fxAsof: new Date("2026-12-13T00:00:00.000Z"),
      }),
    ).not.toBe(digest);

    expect(
      buildRecommendationDigest({
        ...base,
        buckets: buckets.map((bucket) =>
          bucket.categoryKey === "cash"
            ? { ...bucket, currentFen: bucket.currentFen + 1 }
            : bucket,
        ),
      }),
    ).not.toBe(digest);
  });

  it("rejects an invalid fxAsof", () => {
    expectFinanceError(
      () =>
        buildRecommendationDigest({
          ...base,
          fxAsof: "not-a-date",
        }),
      "FX_ASOF_INVALID",
    );
  });
});
