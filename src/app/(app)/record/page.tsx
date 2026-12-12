import type { Metadata } from "next";

import { RecordForm } from "@/components/record/record-form";
import { loadRecordPageData } from "@/lib/record/load";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "记一笔",
};

export default async function RecordPage() {
  const data = await loadRecordPageData();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">记一笔</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          30 秒记下本月资产
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          已自动复制上次持仓。修改金额和币种后保存，首页会按本月数据生成本月建议。
        </p>
      </div>

      <RecordForm
        latest={data.latest}
        fx={data.fx}
        monthlyBudgetFen={data.monthlyBudgetFen}
        defaultMonthKey={data.defaultMonthKey}
      />
    </div>
  );
}
