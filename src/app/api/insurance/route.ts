import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";
import {
  SettingsValidationError,
  parseMonthDay,
  parseNonEmptyText,
  parseOptionalYuanToFen,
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
    const name = parseNonEmptyText(data.name, "保险名称", 50);
    const renewalMonthDay = parseMonthDay(data.renewalMonthDay);
    const annualPremiumFen = parseOptionalYuanToFen(
      data.annualPremiumYuan,
      "年保费",
    );

    const noteText =
      typeof data.note === "string" ? data.note.trim() : "";
    if (noteText.length > 200) {
      throw new SettingsValidationError("备注不能超过 200 个字");
    }

    const reminder = await prisma.insuranceReminder.create({
      data: {
        name,
        renewalMonthDay,
        annualPremiumFen,
        note: noteText || null,
      },
    });

    revalidatePath("/settings");
    return NextResponse.json({ ok: true, id: reminder.id });
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 },
      );
    }
    console.error("添加保险提醒失败", error);
    return NextResponse.json(
      { message: "添加失败，请稍后重试" },
      { status: 500 },
    );
  }
}
