import { NextResponse } from "next/server";

import {
  loadQdiiBoard,
  refreshQdiiWatchItems,
} from "@/lib/market/qdii-fetcher";

export async function POST() {
  try {
    await refreshQdiiWatchItems({ force: true });
    const items = await loadQdiiBoard({ refresh: false });
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    console.error("刷新 QDII 行情失败", error);
    return NextResponse.json(
      { message: "行情刷新失败，请稍后重试；当前数据仍可查看。" },
      { status: 502 },
    );
  }
}
