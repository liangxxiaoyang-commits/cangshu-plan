import { createHash } from "node:crypto";

import { FinanceValidationError } from "./errors";
import type { CategoryKey } from "./rebalance";

/**
 * 月度建议幂等指纹输入。
 *
 * 仅包含影响确定性结果的字段，避免 UI 或无关字段变化导致重复生成建议。
 * 资产值按 categoryKey 排序后参与哈希，保证 bucket 顺序变化不影响 digest。
 *
 * 注意：本模块使用 node:crypto，仅可在服务端（Route Handler / Server Action /
 * Vitest）导入；客户端组件请只导入类型或纯计算函数。
 */
export interface RecommendationSettingsFingerprint {
  emergencyMode: string;
  cashOverflowStrategy: string;
  cashCapFen: number;
  minTradeFen: number;
}

export interface RecommendationDigestInput {
  monthKey: string;
  policyVersionId: string;
  newContributionFen: number;
  fxAsof: Date | string;
  buckets: ReadonlyArray<{
    categoryKey: CategoryKey;
    currentFen: number;
  }>;
  /** 影响建议结果的设置；缺省时按 null 参与指纹。 */
  settings?: RecommendationSettingsFingerprint;
}

export interface RecommendationDigestPayload {
  monthKey: string;
  policyVersionId: string;
  newContributionFen: number;
  fxAsof: string;
  sortedBucketValues: Array<{
    categoryKey: CategoryKey;
    currentFen: number;
  }>;
  settings: RecommendationSettingsFingerprint | null;
}

function assertNonEmpty(value: string, field: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new FinanceValidationError(
      "AMOUNT_INVALID",
      `${field} 不能为空`,
    );
  }
}

/**
 * 生成 sha256 幂等指纹。
 *
 * digest = sha256(JSON.stringify({
 *   monthKey,
 *   policyVersionId,
 *   newContributionFen,
 *   fxAsof,
 *   sortedBucketValues,
 *   settings
 * }))
 *
 * settings 是影响建议结果的设置指纹（应急金模式、封顶金额、溢出策略、
 * 最小交易额）。它不改变历史建议，只保证设置变化后会生成新建议。
 */
export function buildRecommendationDigest(
  input: RecommendationDigestInput,
): string {
  assertNonEmpty(input.monthKey, "monthKey");
  assertNonEmpty(input.policyVersionId, "policyVersionId");

  if (!Number.isSafeInteger(input.newContributionFen)) {
    throw new FinanceValidationError(
      "AMOUNT_INVALID",
      `newContributionFen 必须为安全整数分，当前值：${String(input.newContributionFen)}`,
    );
  }

  const settings = input.settings ?? null;
  if (settings) {
    assertNonEmpty(settings.emergencyMode, "settings.emergencyMode");
    assertNonEmpty(
      settings.cashOverflowStrategy,
      "settings.cashOverflowStrategy",
    );
    if (
      !Number.isSafeInteger(settings.cashCapFen) ||
      settings.cashCapFen < 0
    ) {
      throw new FinanceValidationError(
        "AMOUNT_INVALID",
        "settings.cashCapFen 必须为非负安全整数分",
      );
    }
    if (
      !Number.isSafeInteger(settings.minTradeFen) ||
      settings.minTradeFen < 0
    ) {
      throw new FinanceValidationError(
        "AMOUNT_INVALID",
        "settings.minTradeFen 必须为非负安全整数分",
      );
    }
  }

  const asof =
    input.fxAsof instanceof Date ? input.fxAsof : new Date(input.fxAsof);
  if (Number.isNaN(asof.getTime())) {
    throw new FinanceValidationError(
      "FX_ASOF_INVALID",
      "fxAsof 不是合法时间",
    );
  }

  const sortedBucketValues = input.buckets
    .map((bucket) => {
      if (!Number.isSafeInteger(bucket.currentFen) || bucket.currentFen < 0) {
        throw new FinanceValidationError(
          "AMOUNT_INVALID",
          `buckets.${bucket.categoryKey}.currentFen 必须为非负安全整数分`,
        );
      }
      return {
        categoryKey: bucket.categoryKey,
        currentFen: bucket.currentFen,
      };
    })
    .sort((a, b) => a.categoryKey.localeCompare(b.categoryKey));

  const payload: RecommendationDigestPayload = {
    monthKey: input.monthKey,
    policyVersionId: input.policyVersionId,
    newContributionFen: input.newContributionFen,
    fxAsof: asof.toISOString(),
    sortedBucketValues,
    settings,
  };

  return createHash("sha256")
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");
}
