import { NextResponse } from "next/server";

import { sendNotification } from "@/lib/notify/dispatcher";

export const maxDuration = 60;

export async function POST() {
  const result = await sendNotification({
    title: "仓鼠计划推送测试",
    content: [
      "这是一条来自仓鼠计划的测试消息。",
      "如果你看到它，说明推送通道已经配置成功。",
    ].join("\n"),
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        message:
          result.error ??
          "没有发送成功，请检查推送通道配置",
        results: result.results,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    results: result.results,
  });
}
