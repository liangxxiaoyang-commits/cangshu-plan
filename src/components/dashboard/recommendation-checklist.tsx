"use client";

import { useMemo, useState } from "react";

import { Money } from "@/components/money";
import {
  CATEGORY_LABELS,
  type CategoryKey,
} from "@/lib/finance/rebalance";

export interface RecommendationChecklistItem {
  id: string;
  categoryKey: string;
  action: string;
  suggestedFen: number;
  driftBp: number;
  reason: string;
  status: string;
}

type ItemStatus = "PENDING" | "CONFIRMED" | "SKIPPED";

const ACTION_LABELS: Record<string, string> = {
  FILL_EMERGENCY: "补应急金",
  BUY: "买入",
  HOLD: "持有",
  REBALANCE_SELL: "再平衡卖出",
};

function isItemStatus(value: string): value is ItemStatus {
  return (
    value === "PENDING" ||
    value === "CONFIRMED" ||
    value === "SKIPPED"
  );
}

function formatDriftPercent(driftBp: number): string {
  if (driftBp === 0) return "0.0%";
  const digits = Math.abs(driftBp) < 100 ? 2 : 1;
  return `${driftBp > 0 ? "+" : ""}${(driftBp / 100).toFixed(digits)}%`;
}

export function RecommendationChecklist({
  items,
}: {
  items: RecommendationChecklistItem[];
}) {
  const [statuses, setStatuses] = useState<Record<string, ItemStatus>>(
    () => {
      const initial: Record<string, ItemStatus> = {};
      for (const item of items) {
        initial[item.id] = isItemStatus(item.status)
          ? item.status
          : "PENDING";
      }
      return initial;
    },
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const confirmedCount = useMemo(
    () =>
      items.filter((item) => statuses[item.id] === "CONFIRMED")
        .length,
    [items, statuses],
  );

  async function updateStatus(itemId: string, next: ItemStatus) {
    const previous = statuses[itemId] ?? "PENDING";
    if (previous === next || pendingId) return;

    setStatuses((current) => ({ ...current, [itemId]: next }));
    setPendingId(itemId);
    setError("");

    try {
      const response = await fetch(
        `/api/recommendations/items/${encodeURIComponent(itemId)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: next }),
        },
      );

      if (!response.ok) {
        throw new Error("更新失败");
      }
    } catch {
      setStatuses((current) => ({ ...current, [itemId]: previous }));
      setError("打卡保存失败，请重试");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>执行打卡</span>
        <span>
          已执行 <strong className="text-foreground">{confirmedCount}</strong> / {items.length}
        </span>
      </div>

      <ul className="divide-y">
        {items.map((item) => {
          const label =
            CATEGORY_LABELS[item.categoryKey as CategoryKey] ??
            item.categoryKey;
          const status = statuses[item.id] ?? "PENDING";
          const busy = pendingId === item.id;
          const checked = status === "CONFIRMED";
          const skipped = status === "SKIPPED";

          return (
            <li
              key={item.id}
              className={`flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between ${
                skipped ? "opacity-60" : ""
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={busy}
                  aria-label={`标记${label}为已执行`}
                  onChange={(event) =>
                    updateStatus(
                      item.id,
                      event.target.checked ? "CONFIRMED" : "PENDING",
                    )
                  }
                  className="mt-1 h-4 w-4 rounded border-border"
                  style={{ accentColor: "hsl(var(--primary))" }}
                />

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-medium ${
                        skipped ? "line-through" : ""
                      }`}
                    >
                      {label}
                    </span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                      {ACTION_LABELS[item.action] ?? item.action}
                    </span>
                    <span
                      className={`text-[11px] ${
                        Math.abs(item.driftBp) >= 1_000
                          ? "text-destructive"
                          : "text-muted-foreground"
                      }`}
                    >
                      偏离 {formatDriftPercent(item.driftBp)}
                    </span>
                  </div>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {item.reason}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 pl-7 sm:pl-0">
                <span className="text-sm font-semibold tabular-nums">
                  <Money fen={item.suggestedFen} />
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    updateStatus(
                      item.id,
                      skipped ? "PENDING" : "SKIPPED",
                    )
                  }
                  className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
                >
                  {skipped ? "恢复" : "跳过"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
