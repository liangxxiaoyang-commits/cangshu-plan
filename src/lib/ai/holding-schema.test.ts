import { describe, expect, it } from "vitest";

import { ParsedHoldingsSchema } from "./holding-schema";

describe("ParsedHoldingsSchema", () => {
  it("accepts a valid recognition result", () => {
    const result = ParsedHoldingsSchema.parse({
      items: [
        {
          name: "纳指ETF联接",
          platform: "支付宝",
          categoryKey: "global_equity",
          currency: "CNY",
          amountYuan: 12345.67,
          confidence: "high",
          note: null,
        },
      ],
      warnings: [],
    });

    expect(result.items[0]?.name).toBe("纳指ETF联接");
    expect(result.items[0]?.amountYuan).toBe(12345.67);
  });

  it("coerces numeric strings from the model", () => {
    const result = ParsedHoldingsSchema.parse({
      items: [
        {
          name: "货币基金",
          categoryKey: "cash",
          currency: "CNY",
          amountYuan: "10000.50",
          confidence: "medium",
        },
      ],
    });

    expect(result.items[0]?.amountYuan).toBe(10000.5);
  });

  it("rejects unknown categories, currencies, or confidence", () => {
    expect(() =>
      ParsedHoldingsSchema.parse({
        items: [
          {
            name: "未知",
            categoryKey: "bond",
            currency: "CNY",
            amountYuan: 1,
            confidence: "high",
          },
        ],
      }),
    ).toThrow();

    expect(() =>
      ParsedHoldingsSchema.parse({
        items: [
          {
            name: "未知",
            categoryKey: "cash",
            currency: "EUR",
            amountYuan: 1,
            confidence: "high",
          },
        ],
      }),
    ).toThrow();
  });

  it("rejects empty names and negative amounts", () => {
    expect(() =>
      ParsedHoldingsSchema.parse({
        items: [
          {
            name: "",
            categoryKey: "cash",
            currency: "CNY",
            amountYuan: 1,
            confidence: "high",
          },
        ],
      }),
    ).toThrow();

    expect(() =>
      ParsedHoldingsSchema.parse({
        items: [
          {
            name: "测试",
            categoryKey: "cash",
            currency: "CNY",
            amountYuan: -1,
            confidence: "high",
          },
        ],
      }),
    ).toThrow();
  });
});
