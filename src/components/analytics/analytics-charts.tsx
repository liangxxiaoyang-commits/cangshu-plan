"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { AnalyticsRow } from "@/lib/analytics/types";
import {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
} from "@/lib/finance/rebalance";
import { CATEGORY_COLORS } from "@/lib/ui/category-colors";

function formatWan(value: number): string {
  if (Math.abs(value) >= 10_000) {
    return `${(value / 10_000).toFixed(0)}万`;
  }
  return value.toLocaleString("zh-CN");
}

export function AnalyticsCharts({ rows }: { rows: AnalyticsRow[] }) {
  const lineData = rows.map((row) => ({
    month: row.monthKey,
    total: row.totalValueFen / 100,
    cost: row.cumCostFen / 100,
  }));

  const areaData = rows.map((row) => {
    const total = CATEGORY_KEYS.reduce(
      (sum, key) => sum + row.values[key],
      0,
    );
    const entry: Record<string, string | number> = {
      month: row.monthKey,
    };
    for (const key of CATEGORY_KEYS) {
      entry[key] =
        total > 0 ? (row.values[key] / total) * 100 : 0;
    }
    return entry;
  });

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="rounded-2xl border bg-card p-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">总资产与累计本金</h2>
          <p className="text-xs text-muted-foreground">
            两条线越接近，说明市场贡献越小；总资产高于累计本金的部分就是浮盈。
          </p>
        </div>
        <div className="mt-4 h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis
                tickFormatter={(value) => formatWan(Number(value))}
                tick={{ fontSize: 12 }}
                width={56}
              />
              <Tooltip
                formatter={(value) =>
                  `¥${Number(value).toLocaleString("zh-CN")}`
                }
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="total"
                name="总资产"
                stroke="#16a34a"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="cost"
                name="累计本金"
                stroke="#64748b"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">资产占比变化</h2>
          <p className="text-xs text-muted-foreground">
            每一行按当月总资产折算为 100%，看四类资产占比如何随定投变化。
          </p>
        </div>
        <div className="mt-4 h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={areaData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
                tick={{ fontSize: 12 }}
                width={48}
              />
              <Tooltip
                formatter={(value) =>
                  `${Number(value).toFixed(1)}%`
                }
              />
              <Legend />
              {CATEGORY_KEYS.map((key) => (
                <Area
                  key={key}
                  type="monotone"
                  dataKey={key}
                  name={CATEGORY_LABELS[key]}
                  stackId="1"
                  stroke={CATEGORY_COLORS[key]}
                  fill={CATEGORY_COLORS[key]}
                  fillOpacity={0.75}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
