import { NextResponse } from "next/server";

import { hasPrismaErrorCode } from "@/lib/db/errors";
import { updateQdiiManualItem } from "@/lib/market/qdii-fetcher";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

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
  const premiumBp = Number(data.premiumBp);
  const purchaseLimit =
    typeof data.purchaseLimit === "string"
      ? data.purchaseLimit
      : null;

  if (!Number.isFinite(premiumBp)) {
    return NextResponse.json(
      { message: "请输入有效的溢价率" },
      { status: 400 },
    );
  }

  try {
    const item = await updateQdiiManualItem(id, {
      premiumBp,
      purchaseLimit,
    });
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2025")) {
      return NextResponse.json(
        { message: "这条监控项不存在" },
        { status: 404 },
      );
    }
    if (error instanceof Error) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { message: "保存失败，请稍后重试" },
      { status: 500 },
    );
  }
}
