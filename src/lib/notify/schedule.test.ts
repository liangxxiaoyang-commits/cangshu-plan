import { describe, expect, it } from "vitest";

import {
  daysInMonth,
  daysUntilRenewal,
  effectivePayday,
  getDateParts,
  isInsuranceDue,
  isPayday,
} from "./schedule";

describe("notify schedule", () => {
  it("uses the app time zone for date parts", () => {
    const today = getDateParts(
      new Date("2026-12-12T17:30:00.000Z"),
      "Asia/Shanghai",
    );
    expect(today).toEqual({
      year: 2026,
      month: 12,
      day: 13,
      monthKey: "2026-12",
    });
  });

  it("clamps payday to the end of the month", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(effectivePayday(2026, 2, 31)).toBe(28);
    expect(
      isPayday(
        new Date("2026-02-28T10:00:00+08:00"),
        31,
        "Asia/Shanghai",
      ),
    ).toBe(true);
  });

  it("calculates days until renewal and handles past dates", () => {
    const today = {
      year: 2026,
      month: 11,
      day: 1,
      monthKey: "2026-11",
    };
    expect(daysUntilRenewal("11-15", today)).toBe(14);
    expect(isInsuranceDue("11-15", today)).toBe(true);
    expect(isInsuranceDue("11-16", today)).toBe(true);
    expect(isInsuranceDue("11-17", today)).toBe(false);
    expect(daysUntilRenewal("10-01", today)).toBe(334);
  });

  it("returns null for invalid dates", () => {
    const today = {
      year: 2026,
      month: 11,
      day: 1,
      monthKey: "2026-11",
    };
    expect(daysUntilRenewal("13-01", today)).toBeNull();
    expect(daysUntilRenewal("02-30", today)).toBeNull();
  });
});
