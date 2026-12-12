/**
 * 金融纯函数层共享的校验错误。
 *
 * 所有 Finance 模块统一抛出 FinanceValidationError，便于 API 层映射为 422。
 */
export type FinanceValidationCode =
  | "POLICY_TARGET_TOTAL_INVALID"
  | "POLICY_TARGET_INVALID"
  | "BUCKET_MISSING"
  | "BUCKET_DUPLICATE"
  | "BUCKET_UNKNOWN"
  | "AMOUNT_INVALID"
  | "CONFIG_INVALID"
  | "FX_ASOF_INVALID"
  | "FX_RATE_INVALID"
  | "DATE_INVALID";

export class FinanceValidationError extends Error {
  readonly code: FinanceValidationCode;

  constructor(code: FinanceValidationCode, message: string) {
    super(message);
    this.name = "FinanceValidationError";
    this.code = code;
  }
}
