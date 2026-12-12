import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { hasPrismaErrorCode } from "@/lib/db/errors";
import { prisma } from "@/lib/db/prisma";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  try {
    await prisma.insuranceReminder.delete({ where: { id } });
    revalidatePath("/settings");
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2025")) {
      return NextResponse.json(
        { message: "这条提醒已经不存在" },
        { status: 404 },
      );
    }
    console.error("删除保险提醒失败", error);
    return NextResponse.json(
      { message: "删除失败，请稍后重试" },
      { status: 500 },
    );
  }
}
