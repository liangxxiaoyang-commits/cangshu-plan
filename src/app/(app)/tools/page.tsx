import type { Metadata } from "next";
import Link from "next/link";

import { LumpSumCalculator } from "@/components/tools/lump-sum-calculator";
import { StressTestSimulator } from "@/components/tools/stress-test-simulator";
import { loadToolsData } from "@/lib/tools/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "工具",
};

export default async function ToolsPage() {
  const data = await loadToolsData();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">工具</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          先算清楚，再决定要不要动手
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          压力测试给你一个下跌时的心理锚点；分批计算器帮你把大额资金拆成可执行的月度计划。
        </p>
        {data.values === null ? (
          <p className="text-xs text-muted-foreground">
            还没有月度快照，压力测试先用示例组合；
            <Link
              href="/record"
              className="ml-1 text-primary underline-offset-4 hover:underline"
            >
              去记一笔
            </Link>
            后会带入真实持仓。
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <StressTestSimulator
          initialValues={data.values}
          monthKey={data.monthKey}
        />
        <LumpSumCalculator />
      </div>
    </div>
  );
}
