import type { Metadata } from "next";
import Link from "next/link";

import {
  AdvisorPanel,
  type AdvisorHistoryItem,
} from "@/components/advisor/advisor-panel";
import { Money } from "@/components/money";
import {
  PortfolioAdviceSchema,
  type PortfolioAdvice,
} from "@/lib/ai/advice-schema";
import { prisma } from "@/lib/db/prisma";
import { loadDashboardData } from "@/lib/plan/monthly";

interface AdviceLogRow {
  id: string;
  headline: string;
  createdAt: Date;
  payloadJson: string;
}

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI 顾问",
};

export default async function AdvisorPage() {
  const dashboard = await loadDashboardData();

  if (dashboard.status !== "READY") {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">AI 顾问</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            带反方观点的配置复盘
          </h1>
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">还没有可分析的数据</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            先记录本月快照，AI 才能基于真实的配置偏离、应急金水位和 QDII
            溢价生成复盘建议。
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

  const logs = (await prisma.aiAdviceLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
  })) as AdviceLogRow[];

  const history: AdvisorHistoryItem[] = logs.map((log) => ({
    id: log.id,
    headline: log.headline,
    createdAt: log.createdAt.toISOString(),
  }));

  let latestAdvice: PortfolioAdvice | null = null;
  if (logs[0]) {
    try {
      latestAdvice = PortfolioAdviceSchema.parse(
        JSON.parse(logs[0].payloadJson),
      );
    } catch {
      latestAdvice = null;
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">AI 顾问</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          带反方观点的配置复盘
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          它是复盘教练，不是自动投顾。默认立场是遵守既定政策、减少折腾、默认不操作。
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">当前快照</p>
          <p className="mt-2 text-xl font-semibold">
            {dashboard.snapshot.monthKey}
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">总资产</p>
          <p className="mt-2 text-xl font-semibold">
            <Money fen={dashboard.totalValueFen} />
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">应急金水位</p>
          <p className="mt-2 text-xl font-semibold">
            {(dashboard.cashMonthsTenths / 10).toFixed(1)}
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              / {dashboard.settings.emergencyTargetMonth} 个月
            </span>
          </p>
        </div>
      </section>

      <AdvisorPanel
        latestAdvice={latestAdvice}
        history={history}
        monthKey={dashboard.snapshot.monthKey}
      />
    </div>
  );
}
