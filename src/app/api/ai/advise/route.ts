import { createOpenAI } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { NextResponse } from "next/server";

import { PortfolioAdviceSchema } from "@/lib/ai/advice-schema";
import { loadAnalyticsData } from "@/lib/analytics/load";
import { prisma } from "@/lib/db/prisma";
import {
  CATEGORY_LABELS,
  type CategoryKey,
} from "@/lib/finance/rebalance";
import { loadQdiiBoard } from "@/lib/market/qdii-fetcher";
import { loadDashboardData } from "@/lib/plan/monthly";

export const maxDuration = 60;

const SYSTEM_PROMPT = `你是「仓鼠计划」的资产配置复盘教练，不是自动投顾。

铁律：
1. 只能引用输入 JSON 中已有的数字和结论；严禁心算、重算、修改政策或持仓。
2. 默认立场是遵守既定政策、减少折腾、默认不操作。若提出战术微调，单次幅度不超过 5 个百分点，并说明为什么值得。
3. 每条行动必须同时包含：依据、反方观点（为什么可能错）、失效条件（出现什么情况时作废）。
4. 严禁推荐具体个股、基金代码或承诺收益，不制造焦虑。
5. 输出中不要重复具体金额（元），用百分比或定性描述代替；金额只用于你的判断。
6. 风险提醒优先检查：应急金不足、QDII 高溢价、严重偏离、数据过期、未来大额支出。
7. 用普通人能读懂的中文，不要使用英文缩写或内部代码。`;

export async function POST() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { message: "AI 服务未配置，请先在部署环境填写密钥" },
      { status: 503 },
    );
  }

  const dashboard = await loadDashboardData();
  if (dashboard.status !== "READY") {
    return NextResponse.json(
      {
        message:
          "还没有可分析的月度快照，请先到「记一笔」录入本月资产。",
      },
      { status: 409 },
    );
  }

  if (dashboard.settings.aiProvider !== "openrouter") {
    return NextResponse.json(
      {
        message:
          "当前仅启用 OpenRouter，请到设置页把 AI 服务商切回 OpenRouter。",
      },
      { status: 400 },
    );
  }

  const [qdiiBoard, analytics] = await Promise.all([
    loadQdiiBoard({ refresh: true }).catch(() => []),
    loadAnalyticsData().catch(() => []),
  ]);

  const context = {
    monthKey: dashboard.snapshot.monthKey,
    dataAsOf: dashboard.snapshot.fxAsof.toISOString(),
    totalAssetsYuan: dashboard.totalValueFen / 100,
    thisMonthContributionYuan:
      dashboard.snapshot.newContributionFen / 100,
    categories: dashboard.computed.items.map((item) => ({
      label:
        CATEGORY_LABELS[item.categoryKey as CategoryKey] ??
        item.categoryKey,
      targetPercent: item.targetBp / 100,
      actualPercent: item.actualBp / 100,
      driftPercent: item.driftBp / 100,
      level: item.driftLevel,
    })),
    emergency: {
      currentMonths: dashboard.cashMonthsTenths / 10,
      targetMonths: dashboard.settings.emergencyTargetMonth,
      currentYuan: dashboard.categoryValues.cash / 100,
      capYuan: dashboard.cashCapFen / 100,
      gapYuan: dashboard.cashGapFen / 100,
    },
    recommendation: dashboard.recommendation
      ? {
          summary: dashboard.recommendation.summary,
          actions: (
            dashboard.recommendation.items as Array<{
              categoryKey: string;
              action: string;
              suggestedFen: number;
              driftBp: number;
              reason: string;
            }>
          )
            .filter((item) => item.suggestedFen > 0)
            .map((item) => ({
              category:
                CATEGORY_LABELS[item.categoryKey as CategoryKey] ??
                item.categoryKey,
              action: item.action,
              amountYuan: item.suggestedFen / 100,
              driftPercent: item.driftBp / 100,
              reason: item.reason,
            })),
        }
      : null,
    qdii: qdiiBoard
      .filter(
        (item) => !item.stale && item.premiumBp !== null,
      )
      .map((item) => ({
        code: item.code,
        name: item.name,
        premiumPercent: item.premiumBp! / 100,
      })),
    recentMonths: analytics.slice(-6).map((row) => ({
      monthKey: row.monthKey,
      totalYuan: row.totalValueFen / 100,
      contributionYuan: row.newContributionFen / 100,
      returnPercent: row.returnBp / 100,
      checkInPercent:
        row.checkIn?.rateBp !== null &&
        row.checkIn?.rateBp !== undefined
          ? row.checkIn.rateBp / 100
          : null,
    })),
    riskMaxDrawdownPercent:
      dashboard.settings.riskMaxDrawdownBp / 100,
    upcomingExpensesNote:
      dashboard.settings.upcomingExpensesNote ?? null,
  };

  const modelId =
    dashboard.settings.aiModel ||
    process.env.OPENROUTER_MODEL ||
    "google/gemma-4-26b-a4b-it";

  try {
    const provider = createOpenAI({
      apiKey,
      baseURL:
        process.env.OPENROUTER_BASE_URL ??
        "https://openrouter.ai/api/v1",
    });
    const model = provider.chat(
      modelId as Parameters<typeof provider.chat>[0],
    );

    const result = await generateObject({
      model,
      schema: PortfolioAdviceSchema,
      schemaName: "portfolio_advice",
      schemaDescription: "带反方观点和失效条件的配置复盘建议",
      temperature: 0.2,
      system: SYSTEM_PROMPT,
      prompt: JSON.stringify(context),
    });

    const advice = result.object;

    const log = await prisma.aiAdviceLog.create({
      data: {
        monthKey: dashboard.snapshot.monthKey,
        provider: "openrouter",
        model: modelId,
        dataAsof: dashboard.snapshot.fxAsof,
        headline: advice.headline,
        payloadJson: JSON.stringify(advice),
      },
    });

    return NextResponse.json({
      ok: true,
      advice,
      logId: log.id,
    });
  } catch (error) {
    console.error(
      "AI 诊断失败",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      {
        message:
          "AI 诊断失败，请稍后重试；你的设置、快照和持仓没有被修改。",
      },
      { status: 502 },
    );
  }
}
