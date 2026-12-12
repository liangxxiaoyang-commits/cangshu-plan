"use client";

import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import type { CategoryKey } from "@/lib/finance/rebalance";
import { CATEGORY_COLORS } from "@/lib/ui/category-colors";

export interface AllocationSlice {
  categoryKey: CategoryKey;
  label: string;
  valueBp: number;
}

interface DonutTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: AllocationSlice }>;
}

function DonutTooltip({ active, payload }: DonutTooltipProps) {
  if (!active || !payload?.length) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-foreground">{slice.label}</p>
      <p className="text-muted-foreground">
        {(slice.valueBp / 100).toFixed(1)}%
      </p>
    </div>
  );
}

export function AllocationDonut({
  slices,
}: {
  slices: AllocationSlice[];
}) {
  const totalBp = slices.reduce((sum, slice) => sum + slice.valueBp, 0);

  if (totalBp <= 0) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
        暂无持仓占比
      </div>
    );
  }

  return (
    <div className="space-y-3" aria-label="资产占比环形图">
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="valueBp"
              nameKey="label"
              innerRadius={58}
              outerRadius={88}
              paddingAngle={2}
              stroke="none"
              isAnimationActive={false}
            >
              {slices.map((slice) => (
                <Cell
                  key={slice.categoryKey}
                  fill={CATEGORY_COLORS[slice.categoryKey]}
                />
              ))}
            </Pie>
            <Tooltip content={<DonutTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        {slices.map((slice) => (
          <div
            key={slice.categoryKey}
            className="flex items-center gap-2 text-muted-foreground"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: CATEGORY_COLORS[slice.categoryKey],
              }}
            />
            <span className="truncate">{slice.label}</span>
            <span className="ml-auto tabular-nums text-foreground">
              {(slice.valueBp / 100).toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
