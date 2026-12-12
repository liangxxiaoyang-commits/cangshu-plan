export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsValidationError";
  }
}

function toText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

export function parseYuanToFen(value: unknown, label: string): number {
  const text = toText(value);
  if (!text) throw new SettingsValidationError(`${label}不能为空`);

  const yuan = Number(text);
  if (!Number.isFinite(yuan) || yuan < 0) {
    throw new SettingsValidationError(`${label}必须是非负数字`);
  }

  const fen = Math.round(yuan * 100);
  if (!Number.isSafeInteger(fen)) {
    throw new SettingsValidationError(`${label}超出可处理范围`);
  }
  return fen;
}

export function parseOptionalYuanToFen(
  value: unknown,
  label: string,
): number | null {
  const text = toText(value);
  if (!text) return null;
  return parseYuanToFen(value, label);
}

export function parsePercentToBp(
  value: unknown,
  label: string,
): number {
  const text = toText(value);
  if (!text) throw new SettingsValidationError(`${label}不能为空`);

  const percent = Number(text);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new SettingsValidationError(
      `${label}必须在 0 到 100 之间`,
    );
  }

  return Math.round(percent * 100);
}

export function parseIntegerInRange(
  value: unknown,
  label: string,
  min: number,
  max: number,
): number {
  const text = toText(value);
  if (!text) throw new SettingsValidationError(`${label}不能为空`);

  const number = Number(text);
  if (
    !Number.isInteger(number) ||
    number < min ||
    number > max
  ) {
    throw new SettingsValidationError(
      `${label}必须是 ${min} 到 ${max} 之间的整数`,
    );
  }
  return number;
}

export function parseNonEmptyText(
  value: unknown,
  label: string,
  maxLength = 100,
): string {
  const text = toText(value);
  if (!text) throw new SettingsValidationError(`${label}不能为空`);
  if (text.length > maxLength) {
    throw new SettingsValidationError(
      `${label}不能超过 ${maxLength} 个字`,
    );
  }
  return text;
}

export function parseMonthDay(value: unknown): string {
  const text = toText(value);
  const match = /^(\d{1,2})-(\d{1,2})$/.exec(text);
  if (!match) {
    throw new SettingsValidationError(
      "续保日期请用「月-日」格式，例如 11-15",
    );
  }

  const month = Number(match[1]);
  const day = Number(match[2]);
  const daysInMonth = new Date(
    Date.UTC(2000, month, 0),
  ).getUTCDate();

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth
  ) {
    throw new SettingsValidationError("续保日期不是有效日期");
  }

  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function formatFenInput(fen: number): string {
  if (!Number.isSafeInteger(fen) || fen < 0) return "0.00";
  return (fen / 100).toFixed(2);
}

export function formatPercentInput(bp: number): string {
  if (!Number.isSafeInteger(bp) || bp < 0) return "0";
  const text = (bp / 100).toFixed(2).replace(/\.?0+$/, "");
  return text || "0";
}

export const AI_PROVIDERS = [
  "openrouter",
  "google",
  "openai",
  "anthropic",
] as const;

export type AiProvider = (typeof AI_PROVIDERS)[number];

export function parseAiProvider(value: unknown): AiProvider {
  if (
    typeof value === "string" &&
    (AI_PROVIDERS as readonly string[]).includes(value)
  ) {
    return value as AiProvider;
  }
  throw new SettingsValidationError("请选择有效的 AI 服务商");
}

export function parseEmergencyMode(
  value: unknown,
): "STRICT" | "PROPORTIONAL" {
  if (value === "STRICT" || value === "PROPORTIONAL") return value;
  throw new SettingsValidationError("请选择有效的应急金模式");
}

export function parseCashOverflowStrategy(
  value: unknown,
): "PROPORTIONAL" | "FIXED_INCOME" {
  if (value === "PROPORTIONAL" || value === "FIXED_INCOME") {
    return value;
  }
  throw new SettingsValidationError("请选择有效的封顶后处理方式");
}
