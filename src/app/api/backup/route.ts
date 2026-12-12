import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const [
      userSettings,
      policyVersions,
      monthlySnapshots,
      recommendations,
      qdiiWatchItems,
      exchangeRateCache,
      insuranceReminders,
      aiAdviceLogs,
      notificationLogs,
    ] = await Promise.all([
      prisma.userSettings.findUnique({ where: { id: "default" } }),
      prisma.policyVersion.findMany({
        orderBy: { versionNumber: "asc" },
      }),
      prisma.monthlySnapshot.findMany({
        orderBy: { monthKey: "asc" },
        include: { items: true },
      }),
      prisma.recommendation.findMany({
        orderBy: { createdAt: "asc" },
        include: { items: true },
      }),
      prisma.qdiiWatchItem.findMany({ orderBy: { code: "asc" } }),
      prisma.exchangeRateCache.findMany(),
      prisma.insuranceReminder.findMany({
        orderBy: { renewalMonthDay: "asc" },
      }),
      prisma.aiAdviceLog.findMany({
        orderBy: { createdAt: "asc" },
      }),
      prisma.notificationLog.findMany({
        orderBy: { sentAt: "asc" },
      }),
    ]);

    return NextResponse.json(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        data: {
          userSettings,
          policyVersions,
          monthlySnapshots,
          recommendations,
          qdiiWatchItems,
          exchangeRateCache,
          insuranceReminders,
          aiAdviceLogs,
          notificationLogs,
        },
      },
      {
        headers: { "cache-control": "no-store" },
      },
    );
  } catch (error) {
    console.error("生成备份失败", error);
    return NextResponse.json(
      { message: "生成备份失败，请稍后重试" },
      { status: 500 },
    );
  }
}
