import { NextResponse } from "next/server";

import {
  getFxRates,
  saveManualFxRates,
  serializeFxSnapshot,
} from "@/lib/market/fx";

export async function GET() {
  try {
    const snapshot = await getFxRates();
    return NextResponse.json({ ok: true, fx: serializeFxSnapshot(snapshot) });
  } catch (error) {
    console.error("获取汇率失败", error);
    return NextResponse.json(
      { message: "获取汇率失败，请稍后重试" },
      { status: 500 },
    );
  }
}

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
  const usdCny = Number(data.usdCny);
  const hkdCny = Number(data.hkdCny);

  try {
    const snapshot = await saveManualFxRates(usdCny, hkdCny);
    return NextResponse.json({
      ok: true,
      fx: serializeFxSnapshot(snapshot),
    });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { message: "更新汇率失败，请稍后重试" },
      { status: 500 },
    );
  }
}
