import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";
import { FinanceValidationError } from "@/lib/finance/errors";
import {
  CURRENCIES,
  convertToCnyFen,
  type Currency,
  type FxRates,
} from "@/lib/finance/fx";
import { CATEGORY_KEYS } from "@/lib/finance/rebalance";
import { loadDashboardData } from "@/lib/plan/monthly";
import {
  SettingsValidationError,
  parseNonEmptyText,
  parseYuanToFen,
} from "@/lib/settings/validation";

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

interface InputItem {
  categoryKey?: unknown;
  name?: unknown;
  platform?: unknown;
  currency?: unknown;
  amountYuan?: unknown;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "请求格式错误" },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { message: "请求内容不完整" },
      { status: 400 },
    );
  }

  const data = body as Record<string, unknown>;

  try {
    const monthKey = String(data.monthKey ?? "").trim();
    if (!MONTH_PATTERN.test(monthKey)) {
      return NextResponse.json(
        { message: "月份格式应为 YYYY-MM，例如 2026-12" },
        { status: 400 },
      );
    }

    const newContributionFen = parseYuanToFen(
      data.newContributionYuan,
      "本月新增投入",
    );

    const rawFx = data.fxRates;
    if (typeof rawFx !== "object" || rawFx === null) {
      return NextResponse.json(
        { message: "缺少汇率数据，请刷新页面重试" },
        { status: 400 },
      );
    }
    const fxRecord = rawFx as Record<string, unknown>;
    const usd = Number(fxRecord.USD);
    const hkd = Number(fxRecord.HKD);
    if (
      !Number.isSafeInteger(usd) ||
      !Number.isSafeInteger(hkd) ||
      usd <= 0 ||
      hkd <= 0
    ) {
      return NextResponse.json(
        { message: "汇率数据无效，请更新汇率后重试" },
        { status: 400 },
      );
    }
    const rates: FxRates = { CNY: 10_000, USD: usd, HKD: hkd };

    const fxAsof = new Date(String(data.fxAsof ?? ""));
    if (Number.isNaN(fxAsof.getTime())) {
      return NextResponse.json(
        { message: "汇率时间无效，请刷新页面重试" },
        { status: 400 },
      );
    }

    if (!Array.isArray(data.items) || data.items.length === 0) {
      return NextResponse.json(
        { message: "至少录入一项资产" },
        { status: 400 },
      );
    }

    const items = data.items.map((raw, index) => {
      if (typeof raw !== "object" || raw === null) {
        throw new SettingsValidationError(
          `第 ${index + 1} 项资产格式错误`,
        );
      }
      const item = raw as InputItem;
      const categoryKey = String(item.categoryKey ?? "");
      if (!(CATEGORY_KEYS as readonly string[]).includes(categoryKey)) {
        throw new SettingsValidationError(
          `第 ${index + 1} 项资产类别无效`,
        );
      }

      const currency = String(item.currency ?? "");
      if (!(CURRENCIES as readonly string[]).includes(currency)) {
        throw new SettingsValidationError(
          `第 ${index + 1} 项币种无效`,
        );
      }

      const name = parseNonEmptyText(
        item.name,
        `第 ${index + 1} 项资产名称`,
        60,
      );
      const platformText =
        typeof item.platform === "string"
          ? item.platform.trim()
          : "";
      if (platformText.length > 40) {
        throw new SettingsValidationError(
          `第 ${index + 1} 项平台名称不能超过 40 个字`,
        );
      }

      const originalAmountFen = parseYuanToFen(
        item.amountYuan,
        `第 ${index + 1} 项金额`,
      );
      const amountCNYFen = convertToCnyFen(
        originalAmountFen,
        currency as Currency,
        rates,
      );

      return {
        categoryKey,
        name,
        platform: platformText || null,
        currency,
        originalAmountFen,
        amountCNYFen,
      };
    });

    const totalValueFen = items.reduce(
      (sum, item) => sum + item.amountCNYFen,
      0,
    );
    if (!Number.isSafeInteger(totalValueFen)) {
      throw new SettingsValidationError(
        "总市值超出可处理范围，请检查金额",
      );
    }

    const noteText =
      typeof data.note === "string" ? data.note.trim() : "";
    if (noteText.length > 200) {
      throw new SettingsValidationError("备注不能超过 200 个字");
    }

    const snapshot = await prisma.monthlySnapshot.upsert({
      where: { monthKey },
      update: {
        recordedAt: new Date(),
        newContributionFen,
        totalValueFen,
        fxRatesJson: JSON.stringify(rates),
        fxAsof,
        note: noteText || null,
      },
      create: {
        monthKey,
        newContributionFen,
        totalValueFen,
        fxRatesJson: JSON.stringify(rates),
        fxAsof,
        note: noteText || null,
      },
    });

    await prisma.$transaction([
      prisma.snapshotItem.deleteMany({
        where: { snapshotId: snapshot.id },
      }),
      prisma.snapshotItem.createMany({
        data: items.map((item) => ({
          snapshotId: snapshot.id,
          categoryKey: item.categoryKey,
          name: item.name,
          platform: item.platform,
          currency: item.currency,
          originalAmountFen: item.originalAmountFen,
          amountCNYFen: item.amountCNYFen,
        })),
      }),
    ]);

    const dashboard = await loadDashboardData();

    revalidatePath("/");
    revalidatePath("/record");

    return NextResponse.json({
      ok: true,
      monthKey,
      summary:
        dashboard.status === "READY"
          ? dashboard.recommendation?.summary ?? null
          : null,
      warning:
        dashboard.status === "READY"
          ? null
          : "快照已保存，但本月建议暂时无法生成，请检查设置后再打开总览。",
    });
  } catch (error) {
    if (
      error instanceof SettingsValidationError ||
      error instanceof FinanceValidationError
    ) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 },
      );
    }
    console.error("保存月度快照失败", error);
    return NextResponse.json(
      { message: "保存失败，请稍后重试" },
      { status: 500 },
    );
  }
}
