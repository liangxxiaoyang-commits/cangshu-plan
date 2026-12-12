import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";
import { validatePolicyTargets } from "@/lib/finance/rebalance";
import {
  SettingsValidationError,
  parseNonEmptyText,
  parsePercentToBp,
} from "@/lib/settings/validation";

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
    const targets = {
      cash: parsePercentToBp(data.cashPercent, "现金"),
      fixed_income: parsePercentToBp(
        data.fixedIncomePercent,
        "债券",
      ),
      global_equity: parsePercentToBp(
        data.globalEquityPercent,
        "全球权益",
      ),
      gold: parsePercentToBp(data.goldPercent, "黄金"),
    };

    const totalBp = Object.values(targets).reduce(
      (sum, value) => sum + value,
      0,
    );
    if (totalBp !== 10_000) {
      return NextResponse.json(
        { message: "四项比例合计必须等于 100%" },
        { status: 400 },
      );
    }

    validatePolicyTargets(targets);
    const reason = parseNonEmptyText(
      data.reason,
      "修改原因",
      200,
    );
    if (reason.length < 2) {
      return NextResponse.json(
        { message: "请填写至少 2 个字的修改原因" },
        { status: 400 },
      );
    }

    const current = await prisma.policyVersion.findFirst({
      where: { isActive: true },
      orderBy: { versionNumber: "desc" },
    });

    const [, created] = await prisma.$transaction([
      prisma.policyVersion.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      }),
      prisma.policyVersion.create({
        data: {
          reason,
          targetsBpJson: JSON.stringify(targets),
          warnBandBp: current?.warnBandBp ?? 500,
          rebalanceBandBp: current?.rebalanceBandBp ?? 1_000,
          isActive: true,
        },
      }),
    ]);

    revalidatePath("/");
    revalidatePath("/settings");

    return NextResponse.json({
      ok: true,
      versionNumber: created.versionNumber,
    });
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 },
      );
    }
    console.error("保存目标配置失败", error);
    return NextResponse.json(
      { message: "保存失败，请稍后重试" },
      { status: 500 },
    );
  }
}
