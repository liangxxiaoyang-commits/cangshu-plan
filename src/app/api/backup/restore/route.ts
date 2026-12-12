import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";

export const maxDuration = 60;

type JsonRecord = Record<string, any>;

function asRecord(value: unknown): JsonRecord {
  if (typeof value !== "object" || value === null) {
    throw new Error("备份内容格式不正确");
  }
  return value as JsonRecord;
}

function asArray(value: unknown): JsonRecord[] {
  if (!Array.isArray(value)) {
    throw new Error("备份内容缺少数组字段");
  }
  return value.map(asRecord);
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function number(value: unknown, fallback = 0): number {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function date(value: unknown): Date {
  const result = new Date(String(value));
  return Number.isNaN(result.getTime()) ? new Date() : result;
}

function dateOrNull(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const result = new Date(String(value));
  return Number.isNaN(result.getTime()) ? null : result;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "备份文件不是有效的 JSON" },
      { status: 400 },
    );
  }

  try {
    if (typeof body !== "object" || body === null) {
      throw new Error("备份文件格式不正确");
    }
    const payload = body as JsonRecord;
    if (payload.version !== 1) {
      throw new Error("不支持的备份版本");
    }
    const data = asRecord(payload.data);

    const settings = data.userSettings
      ? asRecord(data.userSettings)
      : null;
    const policyVersions = asArray(data.policyVersions);
    const snapshots = asArray(data.monthlySnapshots);
    const recommendations = asArray(data.recommendations);
    const qdiiItems = asArray(data.qdiiWatchItems);
    const exchangeRates = asArray(data.exchangeRateCache);
    const insurance = asArray(data.insuranceReminders);
    const adviceLogs = asArray(data.aiAdviceLogs);
    const notificationLogs = data.notificationLogs
      ? asArray(data.notificationLogs)
      : [];

    const operations: any[] = [
      prisma.recommendationItem.deleteMany(),
      prisma.recommendation.deleteMany(),
      prisma.snapshotItem.deleteMany(),
      prisma.monthlySnapshot.deleteMany(),
      prisma.policyVersion.deleteMany(),
      prisma.qdiiWatchItem.deleteMany(),
      prisma.exchangeRateCache.deleteMany(),
      prisma.insuranceReminder.deleteMany(),
      prisma.aiAdviceLog.deleteMany(),
      prisma.notificationLog.deleteMany(),
      prisma.userSettings.deleteMany(),
    ];

    if (settings) {
      operations.push(
        prisma.userSettings.create({
          data: {
            id: text(settings.id, "default"),
            monthlyBudgetFen: number(settings.monthlyBudgetFen, 500_000),
            monthlyExpenseFen: number(
              settings.monthlyExpenseFen,
              500_000,
            ),
            emergencyTargetMonth: number(
              settings.emergencyTargetMonth,
              6,
            ),
            emergencyMode: text(
              settings.emergencyMode,
              "PROPORTIONAL",
            ),
            cashOverflowStrategy: text(
              settings.cashOverflowStrategy,
              "PROPORTIONAL",
            ),
            minTradeFen: number(settings.minTradeFen, 10_000),
            paydayOfMonth: number(settings.paydayOfMonth, 10),
            riskMaxDrawdownBp: number(
              settings.riskMaxDrawdownBp,
              1_500,
            ),
            upcomingExpensesNote: settings.upcomingExpensesNote ?? null,
            aiProvider: text(settings.aiProvider, "openrouter"),
            aiModel: text(
              settings.aiModel,
              "google/gemma-4-26b-a4b-it",
            ),
          },
        }),
      );
    }

    for (const raw of policyVersions) {
      const policy = asRecord(raw);
      const versionNumber = Number(policy.versionNumber);
      const createData: any = {
        id: text(policy.id),
        reason: text(policy.reason, "恢复的配置"),
        targetsBpJson: text(policy.targetsBpJson, "{}"),
        warnBandBp: number(policy.warnBandBp, 500),
        rebalanceBandBp: number(policy.rebalanceBandBp, 1_000),
        isActive: Boolean(policy.isActive),
        createdAt: date(policy.createdAt),
      };
      if (Number.isInteger(versionNumber)) {
        createData.versionNumber = versionNumber;
      }
      operations.push(prisma.policyVersion.create({ data: createData }));
    }

    for (const raw of snapshots) {
      const snapshot = asRecord(raw);
      const items = asArray(snapshot.items);
      operations.push(
        prisma.monthlySnapshot.create({
          data: {
            id: text(snapshot.id),
            monthKey: text(snapshot.monthKey),
            recordedAt: date(snapshot.recordedAt),
            newContributionFen: number(snapshot.newContributionFen),
            totalValueFen: number(snapshot.totalValueFen),
            fxRatesJson: text(snapshot.fxRatesJson, "{}"),
            fxAsof: date(snapshot.fxAsof),
            note: snapshot.note ?? null,
            items: {
              create: items.map((item) => {
                const row = asRecord(item);
                return {
                  id: text(row.id),
                  categoryKey: text(row.categoryKey),
                  name: text(row.name),
                  platform: row.platform ?? null,
                  currency: text(row.currency, "CNY"),
                  originalAmountFen: number(row.originalAmountFen),
                  amountCNYFen: number(row.amountCNYFen),
                };
              }),
            },
          },
        }),
      );
    }

    for (const raw of recommendations) {
      const recommendation = asRecord(raw);
      const items = asArray(recommendation.items);
      operations.push(
        prisma.recommendation.create({
          data: {
            id: text(recommendation.id),
            monthKey: text(recommendation.monthKey),
            policyVersionId: text(recommendation.policyVersionId),
            dataAsof: date(recommendation.dataAsof),
            digest: text(recommendation.digest),
            inputsJson: text(recommendation.inputsJson, "{}"),
            summary: text(recommendation.summary),
            status: text(recommendation.status, "PROPOSED"),
            createdAt: date(recommendation.createdAt),
            items: {
              create: items.map((item) => {
                const row = asRecord(item);
                return {
                  id: text(row.id),
                  categoryKey: text(row.categoryKey),
                  action: text(row.action, "HOLD"),
                  suggestedFen: number(row.suggestedFen),
                  actualFen:
                    row.actualFen === null ||
                    row.actualFen === undefined
                      ? null
                      : number(row.actualFen),
                  driftBp: number(row.driftBp),
                  reason: text(row.reason),
                  status: text(row.status, "PENDING"),
                  executedAt: dateOrNull(row.executedAt),
                };
              }),
            },
          },
        }),
      );
    }

    for (const raw of qdiiItems) {
      const item = asRecord(raw);
      operations.push(
        prisma.qdiiWatchItem.create({
          data: {
            id: text(item.id),
            code: text(item.code),
            name: text(item.name),
            categoryKey: text(item.categoryKey),
            lastPriceFen:
              item.lastPriceFen === null ||
              item.lastPriceFen === undefined
                ? null
                : number(item.lastPriceFen),
            iopvFen:
              item.iopvFen === null || item.iopvFen === undefined
                ? null
                : number(item.iopvFen),
            premiumBp:
              item.premiumBp === null ||
              item.premiumBp === undefined
                ? null
                : number(item.premiumBp),
            purchaseLimit: item.purchaseLimit ?? null,
            sourceType: text(item.sourceType, "AUTO"),
            dataAsof: dateOrNull(item.dataAsof),
          },
        }),
      );
    }

    for (const raw of exchangeRates) {
      const rate = asRecord(raw);
      operations.push(
        prisma.exchangeRateCache.create({
          data: {
            currency: text(rate.currency),
            rateScaled: number(rate.rateScaled),
            dataAsof: date(rate.dataAsof),
          },
        }),
      );
    }

    for (const raw of insurance) {
      const reminder = asRecord(raw);
      operations.push(
        prisma.insuranceReminder.create({
          data: {
            id: text(reminder.id),
            name: text(reminder.name),
            renewalMonthDay: text(reminder.renewalMonthDay),
            annualPremiumFen:
              reminder.annualPremiumFen === null ||
              reminder.annualPremiumFen === undefined
                ? null
                : number(reminder.annualPremiumFen),
            lastNotifiedYear:
              reminder.lastNotifiedYear === null ||
              reminder.lastNotifiedYear === undefined
                ? null
                : number(reminder.lastNotifiedYear),
            note: reminder.note ?? null,
          },
        }),
      );
    }

    for (const raw of adviceLogs) {
      const log = asRecord(raw);
      operations.push(
        prisma.aiAdviceLog.create({
          data: {
            id: text(log.id),
            monthKey: text(log.monthKey),
            provider: text(log.provider),
            model: text(log.model),
            dataAsof: date(log.dataAsof),
            headline: text(log.headline),
            payloadJson: text(log.payloadJson, "{}"),
            createdAt: date(log.createdAt),
          },
        }),
      );
    }

    for (const raw of notificationLogs) {
      const log = asRecord(raw);
      operations.push(
        prisma.notificationLog.create({
          data: {
            id: text(log.id),
            kind: text(log.kind),
            dedupeKey: text(log.dedupeKey),
            sentAt: date(log.sentAt),
            channelsJson: text(log.channelsJson, "[]"),
          },
        }),
      );
    }

    await prisma.$transaction(operations);

    try {
      const sequenceRows = await prisma.$queryRawUnsafe<
        Array<{ seq: string | null }>
      >(
        `SELECT pg_get_serial_sequence('policy_versions', 'versionNumber') AS seq`,
      );
      const sequence = sequenceRows[0]?.seq;
      if (sequence) {
        await prisma.$queryRawUnsafe(
          `SELECT setval('${sequence}', COALESCE((SELECT MAX("versionNumber") FROM policy_versions), 0) + 1, false)`,
        );
      }
    } catch {
      // 序号重置失败不影响数据恢复；下一次版本号可能从更高值开始。
    }

    return NextResponse.json({
      ok: true,
      counts: {
        policyVersions: policyVersions.length,
        monthlySnapshots: snapshots.length,
        recommendations: recommendations.length,
        qdiiWatchItems: qdiiItems.length,
        insuranceReminders: insurance.length,
        notificationLogs: notificationLogs.length,
      },
    });
  } catch (error) {
    console.error("恢复备份失败", error);
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? `恢复失败：${error.message}`
            : "恢复失败，请检查备份文件",
      },
      { status: 400 },
    );
  }
}
