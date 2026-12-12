import type { Metadata } from "next";
import Link from "next/link";

import { AnalyticsCharts } from "@/components/analytics/analytics-charts";
import { MonthlyTable } from "@/components/analytics/monthly-table";
import { Money } from "@/components/money";
import { loadAnalyticsData } from "@/lib/analytics/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "复盘",
};

export default async function AnalyticsPage() {
  const rows = await loadAnalyticsData();

  if (rows.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">复盘</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            历史资产曲线与收益复盘
          </h1>
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">还没有月度记录</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            先记一笔月度快照。之后这里会显示总资产与累计本金曲线、资产占比变化、每月收益和打卡率。
          </p>
          <Link
            href="/record"
            className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            去记一笔
          </Link>
        </div>
      </div>
    );
  }

  const latest = rows[rows.length - 1]!;
  const totalValueFen = latest.totalValueFen;
  const cumulativeCostFen = latest.cumCostFen;
  const totalProfitFen = totalValueFen - cumulativeCostFen;
  const totalReturnBp =
    cumulativeCostFen > 0
      ? Math.round((totalProfitFen * 10_000) / cumulativeCostFen)
      : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">复盘</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          历史资产曲线与收益复盘
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          用月度快照看长期变化，不被单日涨跌影响。收益率采用 Modified
          Dietz 简化口径，已考虑每月新增投入。
        </p>
        <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
          首次记录前的存量资产会计入首月盈亏；如果从已有持仓开始，建议首次记录的「新增投入」填写当时的期初总资产，收益曲线会更准确。
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">当前总资产</p>
          <p className="mt-2 text-2xl font-semibold">
            <Money fen={totalValueFen} />
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">累计投入</p>
          <p className="mt-2 text-2xl font-semibold">
            <Money fen={cumulativeCostFen} />
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">累计盈亏</p>
          <p
            className={`mt-2 text-2xl font-semibold ${
              totalProfitFen >= 0 ? "text-primary" : "text-destructive"
            }`}
          >
            <Money fen={totalProfitFen} />
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">累计收益率</p>
          <p
            className={`mt-2 text-2xl font-semibold ${
              totalReturnBp >= 0 ? "text-primary" : "text-destructive"
            }`}
          >
            {(totalReturnBp / 100).toFixed(2)}%
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            共 {rows.length} 个月记录
          </p>
        </div>
      </section>

      <AnalyticsCharts rows={rows} />
      <MonthlyTable rows={rows} />
    </div>
  );
}
