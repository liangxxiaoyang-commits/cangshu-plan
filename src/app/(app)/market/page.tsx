import type { Metadata } from "next";

import { QdiiBoard } from "@/components/market/qdii-board";
import { loadQdiiBoard } from "@/lib/market/qdii-fetcher";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "QDII 看板",
};

export default async function MarketPage() {
  const items = await loadQdiiBoard({ refresh: true });

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">QDII 看板</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          QDII 溢价与限购
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          溢价率 =（场内价格 − IOPV）÷ IOPV。溢价超过
          3% 时，首页的「本月该买啥」会提醒改用场外联接基金分批申购。
        </p>
      </div>

      <QdiiBoard initialItems={items} />
    </div>
  );
}
