import { describe, expect, it } from "vitest";

import {
  AI_PROVIDERS,
  SettingsValidationError,
  formatFenInput,
  formatPercentInput,
  parseAiProvider,
  parseCashOverflowStrategy,
  parseEmergencyMode,
  parseIntegerInRange,
  parseMonthDay,
  parseOptionalYuanToFen,
  parsePercentToBp,
  parseYuanToFen,
} from "./validation";

function expectSettingsError(action: () => unknown) {
  expect(action).toThrowError(SettingsValidationError);
}

describe("金额与比例输入", () => {
  it("converts yuan strings to fen", () => {
    expect(parseYuanToFen("5000", "金额")).toBe(500_000);
    expect(parseYuanToFen("123.45", "金额")).toBe(12_345);
    expect(parseOptionalYuanToFen("", "年保费")).toBeNull();
  });

  it("rejects empty, negative, or non-numeric amounts", () => {
    expectSettingsError(() => parseYuanToFen("", "金额"));
    expectSettingsError(() => parseYuanToFen("-1", "金额"));
    expectSettingsError(() => parseYuanToFen("abc", "金额"));
  });

  it("converts percentages to integer basis points", () => {
    expect(parsePercentToBp("15", "现金")).toBe(1_500);
    expect(parsePercentToBp("33.33", "债券")).toBe(3_333);
    expectSettingsError(() => parsePercentToBp("101", "现金"));
  });

  it("formats values for form inputs", () => {
    expect(formatFenInput(500_000)).toBe("5000.00");
    expect(formatPercentInput(1_500)).toBe("15");
    expect(formatPercentInput(3_333)).toBe("33.33");
  });
});

describe("整数、日期与枚举", () => {
  it("validates integer ranges", () => {
    expect(parseIntegerInRange("6", "目标月数", 1, 24)).toBe(6);
    expectSettingsError(() =>
      parseIntegerInRange("0", "目标月数", 1, 24),
    );
    expectSettingsError(() =>
      parseIntegerInRange("1.5", "目标月数", 1, 24),
    );
  });

  it("validates month-day strings", () => {
    expect(parseMonthDay("11-15")).toBe("11-15");
    expect(parseMonthDay("2-29")).toBe("02-29");
    expectSettingsError(() => parseMonthDay("2-30"));
    expectSettingsError(() => parseMonthDay("13-01"));
    expectSettingsError(() => parseMonthDay("11/15"));
  });

  it("accepts only known settings options", () => {
    expect(parseEmergencyMode("STRICT")).toBe("STRICT");
    expect(parseCashOverflowStrategy("FIXED_INCOME")).toBe(
      "FIXED_INCOME",
    );
    expect(parseAiProvider("openrouter")).toBe("openrouter");
    expect(AI_PROVIDERS).toContain("google");
    expectSettingsError(() => parseEmergencyMode("OTHER"));
    expectSettingsError(() => parseAiProvider("unknown"));
  });
});
