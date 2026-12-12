import { describe, expect, it } from "vitest";

import { PortfolioAdviceSchema } from "./advice-schema";

const VALID = {
  healthScore: 82,
  headline: "本月按原政策执行即可",
  defaultStance: "不折腾，继续按目标比例定投。",
  actionChecklist: [
    {
      priority: "medium",
      title: "保持债券定投",
      rationale: "债券仍低于目标比例。",
      counterArgument: "如果利率快速上行，债券短期可能继续回撤。",
      invalidationCondition: "债券占比回到目标或政策调整时失效。",
    },
  ],
  riskAlerts: ["纳指ETF溢价超过3%"],
  mindsetNote: "把注意力放在长期投入，而不是单月涨跌。",
  disclaimer: "仅作配置纪律复盘参考。",
};

describe("PortfolioAdviceSchema", () => {
  it("accepts a valid advice object", () => {
    const result = PortfolioAdviceSchema.parse(VALID);
    expect(result.healthScore).toBe(82);
    expect(result.actionChecklist[0]?.counterArgument).toContain(
      "利率",
    );
  });

  it("rejects an invalid score or missing counterargument", () => {
    expect(() =>
      PortfolioAdviceSchema.parse({ ...VALID, healthScore: 120 }),
    ).toThrow();

    expect(() =>
      PortfolioAdviceSchema.parse({
        ...VALID,
        actionChecklist: [
          {
            priority: "high",
            title: "调仓",
            rationale: "理由",
            invalidationCondition: "条件",
          },
        ],
      }),
    ).toThrow();
  });

  it("limits the action list to four items", () => {
    expect(() =>
      PortfolioAdviceSchema.parse({
        ...VALID,
        actionChecklist: Array.from({ length: 5 }, () => ({
          priority: "low",
          title: "观察",
          rationale: "理由",
          counterArgument: "反方",
          invalidationCondition: "条件",
        })),
      }),
    ).toThrow();
  });
});
