export interface DateParts {
  year: number;
  month: number;
  day: number;
  monthKey: string;
}

export function getDateParts(
  now: Date,
  timeZone = "Asia/Shanghai",
): DateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(
    parts.find((part) => part.type === "year")?.value,
  );
  const month = Number(
    parts.find((part) => part.type === "month")?.value,
  );
  const day = Number(
    parts.find((part) => part.type === "day")?.value,
  );

  return {
    year,
    month,
    day,
    monthKey: `${year}-${String(month).padStart(2, "0")}`,
  };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function effectivePayday(
  year: number,
  month: number,
  payday: number,
): number {
  return Math.min(
    Math.max(1, Math.floor(payday)),
    daysInMonth(year, month),
  );
}

export function isPayday(
  now: Date,
  payday: number,
  timeZone = "Asia/Shanghai",
): boolean {
  const today = getDateParts(now, timeZone);
  return (
    today.day === effectivePayday(today.year, today.month, payday)
  );
}

export function parseMonthDay(
  value: string,
): { month: number; day: number } | null {
  const match = /^(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { month, day };
}

export function daysUntilRenewal(
  monthDay: string,
  today: DateParts,
): number | null {
  const parsed = parseMonthDay(monthDay);
  if (!parsed) return null;

  const todayUtc = Date.UTC(
    today.year,
    today.month - 1,
    today.day,
  );
  let target = Date.UTC(
    today.year,
    parsed.month - 1,
    parsed.day,
  );
  const targetDate = new Date(target);
  if (
    targetDate.getUTCMonth() !== parsed.month - 1 ||
    targetDate.getUTCDate() !== parsed.day
  ) {
    return null;
  }

  if (target < todayUtc) {
    target = Date.UTC(
      today.year + 1,
      parsed.month - 1,
      parsed.day,
    );
  }

  return Math.round((target - todayUtc) / 86_400_000);
}

export function isInsuranceDue(
  monthDay: string,
  today: DateParts,
  windowDays = 15,
): boolean {
  const days = daysUntilRenewal(monthDay, today);
  return days !== null && days >= 0 && days <= windowDays;
}
