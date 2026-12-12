import { describe, expect, it } from "vitest";

import {
  CATEGORY_KEYS,
  computeRebalance,
  type CategoryKey,
} from "@/lib/finance/rebalance";

import {
  buildCategoryValues,
  buildRecommendationDraft,
  parseTargets,
  type SettingsDraftInput,
} from "./draft";

const TARGETS: Record<CategoryKey, number> = {
  cash: 1_500,
  fixed_income: 3_500,
  global_equity: 3_500,
  gold: 1_500,
};

const yuan = (value: number) => value * 100;

const SETTINGS: SettingsDraftInput = {
  emergencyMode: "PROPORTIONAL",
  cashOverflowStrategy: "PROPORTIONAL",
  minTradeFen: 10_000,
  monthlyExpenseFen: yuan(5_000),
  emergencyTargetMonth: 6,
  monthlyBudgetFen: yuan(5_000),
};

function makeComputed(newContributionFen: number) {
  const categoryValues: Record<CategoryKey, number> = {
    cash: yuan(15_000),
    fixed_income: yuan(29_000),
    global_equity: yuan(41_000),
    gold: yuan(15_000),
  };

  const computed = computeRebalance({
    buckets: CATEGORY_KEYS.map((categoryKey) => ({
      categoryKey,
      currentFen: categoryValues[categoryKey],
      targetBp: TARGETS[categoryKey],
    })),
    cashCapFen: yuan(30_000),
    emergencyMode: "PROPORTIONAL",
    cashOverflowStrategy: "PROPORTIONAL",
    newContributionFen,
    minTradeFen: SETTINGS.minTradeFen,
    warnBandBp: 500,
    rebalanceBandBp: 1_000,
  });

  return { categoryValues, computed };
}

describe("parseTargets", () => {
  it("parses and validates 10_000 bp targets", () => {
    expect(parseTargets(JSON.stringify(TARGETS))).toEqual(TARGETS);
  });

  it("rejects invalid JSON or an invalid total", () => {
    expect(() => parseTargets("not-json")).toThrow();
    expect(() =>
      parseTargets(JSON.stringify({ ...TARGETS, cash: 1_400 })),
    ).toThrow();
    expect(() =>
      parseTargets(JSON.stringify({ cash: 1_500 })),
    ).toThrow();
  });
});

describe("buildCategoryValues", () => {
  it("groups snapshot items by category", () => {
    const values = buildCategoryValues([
      { categoryKey: "cash", amountCNYFen: 100 },
      { categoryKey: "cash", amountCNYFen: 200 },
      { categoryKey: "gold", amountCNYFen: 50 },
    ]);

    expect(values.cash).toBe(300);
    expect(values.gold).toBe(50);
    expect(values.fixed_income).toBe(0);
    expect(values.global_equity).toBe(0);
  });

  it("rejects unknown categories and invalid amounts", () => {
    expect(() =>
      buildCategoryValues([
        { categoryKey: "bond", amountCNYFen: 100 },
      ]),
    ).toThrow();
    expect(() =>
      buildCategoryValues([
        { categoryKey: "cash", amountCNYFen: -1 },
      ]),
    ).toThrow();
  });
});

describe("buildRecommendationDraft", () => {
  const snapshot = {
    monthKey: "2026-12",
    fxAsof: new Date("2026-12-12T00:00:00.000Z"),
    newContributionFen: yuan(5_000),
    note: "测试快照",
  };

  it("builds summary, items, and a stable digest", () => {
    const { categoryValues, computed } = makeComputed(
      snapshot.newContributionFen,
    );
    const draft = buildRecommendationDraft({
      snapshot,
      policy: {
        id: "pv_1",
        targetsBpJson: JSON.stringify(TARGETS),
        warnBandBp: 500,
        rebalanceBandBp: 1_000,
      },
      settings: SETTINGS,
      categoryValues,
      computed,
    });

    expect(draft.summary).toBe("本月按缺口优先买入");
    expect(draft.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(draft.items).toHaveLength(4);
    expect(
      draft.items.find((item) => item.categoryKey === "cash")?.reason,
    ).toContain("应急金缺口未补满");
    expect(
      draft.items.find(
        (item) => item.categoryKey === "fixed_income",
      )?.reason,
    ).toContain("低于目标");

    const again = buildRecommendationDraft({
      snapshot,
      policy: {
        id: "pv_1",
        targetsBpJson: JSON.stringify(TARGETS),
        warnBandBp: 500,
        rebalanceBandBp: 1_000,
      },
      settings: SETTINGS,
      categoryValues,
      computed,
    });
    expect(again.digest).toBe(draft.digest);
  });

  it("changes the digest when emergency settings change", () => {
    const { categoryValues, computed } = makeComputed(
      snapshot.newContributionFen,
    );
    const policy = {
      id: "pv_1",
      targetsBpJson: JSON.stringify(TARGETS),
      warnBandBp: 500,
      rebalanceBandBp: 1_000,
    };

    const proportional = buildRecommendationDraft({
      snapshot,
      policy,
      settings: { ...SETTINGS, emergencyMode: "PROPORTIONAL" },
      categoryValues,
      computed,
    });
    const strict = buildRecommendationDraft({
      snapshot,
      policy,
      settings: { ...SETTINGS, emergencyMode: "STRICT" },
      categoryValues,
      computed,
    });

    expect(strict.digest).not.toBe(proportional.digest);
  });

  it("uses the no-operation summary when contribution is zero", () => {
    const { categoryValues, computed } = makeComputed(0);
    const draft = buildRecommendationDraft({
      snapshot: { ...snapshot, newContributionFen: 0 },
      policy: {
        id: "pv_1",
        targetsBpJson: JSON.stringify(TARGETS),
        warnBandBp: 500,
        rebalanceBandBp: 1_000,
      },
      settings: SETTINGS,
      categoryValues,
      computed,
    });

    expect(draft.summary).toBe("本月无需操作");
    expect(
      draft.items.every((item) => item.suggestedFen === 0),
    ).toBe(true);
  });
});
