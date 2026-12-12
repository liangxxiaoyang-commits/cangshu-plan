import { NextResponse } from "next/server";

import { hasPrismaErrorCode } from "@/lib/db/errors";
import { prisma } from "@/lib/db/prisma";

const ALLOWED_STATUSES = new Set([
  "PENDING",
  "CONFIRMED",
  "SKIPPED",
] as const);

type AllowedStatus = "PENDING" | "CONFIRMED" | "SKIPPED";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ itemId: string }> },
) {
  const { itemId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "请求格式错误" },
      { status: 400 },
    );
  }

  const rawStatus =
    typeof body === "object" && body !== null && "status" in body
      ? (body as { status?: unknown }).status
      : undefined;

  if (
    typeof rawStatus !== "string" ||
    !ALLOWED_STATUSES.has(rawStatus as AllowedStatus)
  ) {
    return NextResponse.json(
      { message: "status 必须是 PENDING / CONFIRMED / SKIPPED" },
      { status: 400 },
    );
  }

  const status = rawStatus as AllowedStatus;

  try {
    const item = await prisma.recommendationItem.update({
      where: { id: itemId },
      data: {
        status,
        executedAt: status === "CONFIRMED" ? new Date() : null,
      },
    });

    const [pendingCount, confirmedCount] = await Promise.all([
      prisma.recommendationItem.count({
        where: {
          recommendationId: item.recommendationId,
          status: "PENDING",
          suggestedFen: { gt: 0 },
        },
      }),
      prisma.recommendationItem.count({
        where: {
          recommendationId: item.recommendationId,
          status: "CONFIRMED",
          suggestedFen: { gt: 0 },
        },
      }),
    ]);

    const parentStatus =
      pendingCount > 0
        ? "PROPOSED"
        : confirmedCount > 0
          ? "COMPLETED"
          : "SKIPPED";

    await prisma.recommendation.update({
      where: { id: item.recommendationId },
      data: { status: parentStatus },
    });

    return NextResponse.json({
      ok: true,
      item: { id: item.id, status: item.status },
      recommendationStatus: parentStatus,
    });
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2025")) {
      return NextResponse.json(
        { message: "建议项不存在" },
        { status: 404 },
      );
    }
    console.error("更新建议项失败", error);
    return NextResponse.json(
      { message: "更新失败，请稍后重试" },
      { status: 500 },
    );
  }
}
