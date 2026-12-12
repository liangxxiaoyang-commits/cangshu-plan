import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";
import { sendNotification } from "@/lib/notify/dispatcher";
import {
  daysUntilRenewal,
  getDateParts,
  isInsuranceDue,
  isPayday,
} from "@/lib/notify/schedule";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { message: "未配置 CRON_SECRET" },
      { status: 503 },
    );
  }

  if (
    request.headers.get("authorization") !== `Bearer ${secret}`
  ) {
    return NextResponse.json(
      { message: "Unauthorized" },
      { status: 401 },
    );
  }

  const settings = await prisma.userSettings.findUnique({
    where: { id: "default" },
  });
  if (!settings) {
    return NextResponse.json(
      { message: "设置数据缺失" },
      { status: 404 },
    );
  }

  const timeZone = process.env.APP_TIMEZONE ?? "Asia/Shanghai";
  const now = new Date();
  const today = getDateParts(now, timeZone);

  const currentSnapshot = await prisma.monthlySnapshot.findUnique({
    where: { monthKey: today.monthKey },
  });

  const paydayKey = `payday:${today.monthKey}`;
  const paydayLog = await prisma.notificationLog.findUnique({
    where: { dedupeKey: paydayKey },
  });
  const paydayDue =
    isPayday(now, settings.paydayOfMonth, timeZone) &&
    !currentSnapshot &&
    !paydayLog;

  const reminders = await prisma.insuranceReminder.findMany();
  const dueReminders: Array<{
    id: string;
    name: string;
    renewalMonthDay: string;
    days: number;
    dedupeKey: string;
  }> = [];

  for (const reminder of reminders) {
    if (reminder.lastNotifiedYear === today.year) continue;
    if (!isInsuranceDue(reminder.renewalMonthDay, today, 15)) {
      continue;
    }
    const dedupeKey = `insurance:${today.year}:${reminder.id}`;
    const existingLog = await prisma.notificationLog.findUnique({
      where: { dedupeKey },
    });
    if (existingLog) continue;

    dueReminders.push({
      id: reminder.id,
      name: reminder.name,
      renewalMonthDay: reminder.renewalMonthDay,
      days: daysUntilRenewal(reminder.renewalMonthDay, today) ?? 0,
      dedupeKey,
    });
  }

  if (!paydayDue && dueReminders.length === 0) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "今天没有需要发送的提醒",
    });
  }

  const appUrl = (
    process.env.APP_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");
  const lines: string[] = [];

  if (paydayDue) {
    lines.push(
      `今天是发薪日（每月 ${settings.paydayOfMonth} 日）。`,
      "本月还没有记录快照，花 30 秒记一笔，就能生成本月加仓清单。",
      `打开记一笔：${appUrl}/record`,
    );
  }

  if (dueReminders.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push("保险续保提醒：");
    for (const reminder of dueReminders) {
      lines.push(
        `- ${reminder.name}：${reminder.renewalMonthDay}，还有 ${reminder.days} 天`,
      );
    }
  }

  const title =
    paydayDue && dueReminders.length > 0
      ? "仓鼠计划：发薪日与续保提醒"
      : paydayDue
        ? "仓鼠计划：发薪日提醒"
        : "仓鼠计划：保险续保提醒";

  const result = await sendNotification({
    title,
    content: lines.join("\n"),
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        message:
          result.error ??
          "推送发送失败，请检查推送通道配置",
        results: result.results,
      },
      { status: 502 },
    );
  }

  const logs = [];
  if (paydayDue) {
    logs.push({
      kind: "PAYDAY",
      dedupeKey: paydayKey,
      channelsJson: JSON.stringify(result.results),
    });
  }
  for (const reminder of dueReminders) {
    logs.push({
      kind: "INSURANCE",
      dedupeKey: reminder.dedupeKey,
      channelsJson: JSON.stringify(result.results),
    });
  }

  await prisma.notificationLog.createMany({
    data: logs,
    skipDuplicates: true,
  });

  if (dueReminders.length > 0) {
    await prisma.insuranceReminder.updateMany({
      where: { id: { in: dueReminders.map((item) => item.id) } },
      data: { lastNotifiedYear: today.year },
    });
  }

  return NextResponse.json({
    ok: true,
    sent: true,
    payday: paydayDue,
    insuranceReminders: dueReminders.length,
    channels: result.results
      .filter((channel) => channel.ok)
      .map((channel) => channel.label),
  });
}
