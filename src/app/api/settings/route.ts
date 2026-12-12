import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { hasPrismaErrorCode } from "@/lib/db/errors";
import { prisma } from "@/lib/db/prisma";
import {
  SettingsValidationError,
  parseAiProvider,
  parseCashOverflowStrategy,
  parseEmergencyMode,
  parseIntegerInRange,
  parseNonEmptyText,
  parseYuanToFen,
} from "@/lib/settings/validation";

export async function PATCH(request: Request) {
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
    const monthlyBudgetFen = parseYuanToFen(
      data.monthlyBudgetYuan,
      "每月可投资金额",
    );
    if (monthlyBudgetFen <= 0) {
      throw new SettingsValidationError(
        "每月可投资金额必须大于 0",
      );
    }

    const monthlyExpenseFen = parseYuanToFen(
      data.monthlyExpenseYuan,
      "每月基本开支",
    );
    if (monthlyExpenseFen <= 0) {
      throw new SettingsValidationError("每月基本开支必须大于 0");
    }

    const emergencyTargetMonth = parseIntegerInRange(
      data.emergencyTargetMonth,
      "应急金目标月数",
      1,
      24,
    );
    const paydayOfMonth = parseIntegerInRange(
      data.paydayOfMonth,
      "发薪日",
      1,
      31,
    );
    const minTradeFen = parseYuanToFen(
      data.minTradeYuan,
      "单笔最小买入金额",
    );
    const emergencyMode = parseEmergencyMode(data.emergencyMode);
    const cashOverflowStrategy = parseCashOverflowStrategy(
      data.cashOverflowStrategy,
    );
    const aiProvider = parseAiProvider(data.aiProvider);
    const aiModel = parseNonEmptyText(
      data.aiModel,
      "AI 模型",
      100,
    );

    await prisma.userSettings.update({
      where: { id: "default" },
      data: {
        monthlyBudgetFen,
        monthlyExpenseFen,
        emergencyTargetMonth,
        emergencyMode,
        cashOverflowStrategy,
        minTradeFen,
        paydayOfMonth,
        aiProvider,
        aiModel,
      },
    });

    revalidatePath("/");
    revalidatePath("/settings");

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 },
      );
    }
    if (hasPrismaErrorCode(error, "P2025")) {
      return NextResponse.json(
        { message: "设置数据缺失，请先完成初始化" },
        { status: 404 },
      );
    }
    console.error("保存设置失败", error);
    return NextResponse.json(
      { message: "保存失败，请稍后重试" },
      { status: 500 },
    );
  }
}
