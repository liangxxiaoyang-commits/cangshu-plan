"use client";

import { useMemo, useState } from "react";

import { Money } from "@/components/money";
import {
  cardClass,
  helperClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
} from "@/components/settings/form-ui";
import {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  type CategoryKey,
} from "@/lib/finance/rebalance";
import { runStressTest } from "@/lib/finance/stress-test";

const DEFAULT_VALUES: Record<CategoryKey, number> = {
  cash: 1_500_000,
  fixed_income: 3_500_000,
  global_equity: 3_500_000,
  gold: 1_500_000,
};

const SHOCK_FIELDS: Array<{ key: CategoryKey; label: string }> = [
  { key: "global_equity", label: "权益市场跌幅" },
  { key: "gold", label: "黄金跌幅" },
  { key: "fixed_income", label: "债券跌幅" },
];

function toYuanInput(fen: number): string {
  return (fen / 100).toFixed(2);
}

function parseFen(value: string): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number * 100);
}

function formatPercentFromBp(bp: number): string {
  return `${(bp / 100).toFixed(2)}%`;
}

export function StressTestSimulator({
  initialValues,
  monthKey,
}: {
  initialValues: Record<CategoryKey, number> | null;
  monthKey: string | null;
}) {
  const baseValues = initialValues ?? DEFAULT_VALUES;
  const isExample = initialValues === null;

  const [amounts, setAmounts] = useState<Record<CategoryKey, string>>(
    () => ({
      cash: toYuanInput(baseValues.cash),
      fixed_income: toYuanInput(baseValues.fixed_income),
      global_equity: toYuanInput(baseValues.global_equity),
      gold: toYuanInput(baseValues.gold),
    }),
  );
  const [shocks, setShocks] = useState<Record<string, number>>({
    global_equity: -3_000,
    gold: -1_500,
    fixed_income: -300,
  });

  const currentValues = useMemo(() => {
    const values = {} as Record<CategoryKey, number>;
    for (const key of CATEGORY_KEYS) {
      values[key] = parseFen(amounts[key]);
    }
    return values;
  }, [amounts]);

  const result = useMemo(
    () =>
      runStressTest(
        CATEGORY_KEYS.map((categoryKey) => ({
          categoryKey,
          currentFen: currentValues[categoryKey],
          shockBp:
            categoryKey === "cash"
              ? 0
              : (shocks[categoryKey] ?? 0),
        })),
      ),
    [currentValues, shocks],
  );

  const byKey = new Map(
    result.items.map((item) => [item.categoryKey, item]),
  );

  function updateAmount(key: CategoryKey, value: string) {
    setAmounts((previous) => ({ ...previous, [key]: value }));
  }

  function updateShock(key: CategoryKey, percent: number) {
    setShocks((previous) => ({
      ...previous,
      [key]: Math.round(percent * 100),
    }));
  }

  function handleReset() {
    setAmounts({
      cash: toYuanInput(baseValues.cash),
      fixed_income: toYuanInput(baseValues.fixed_income),
      global_equity: toYuanInput(baseValues.global_equity),
      gold: toYuanInput(baseValues.gold),
    });
    setShocks({
      global_equity: -3_000,
      gold: -1_500,
      fixed_income: -300,
    });
  }

  const drawdownPercent = result.totalDrawdownBp / 100;

  return (
    <section className={cardClass}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">市场大跌压力测试</h2>
        <p className={helperClass}>
          拖动滑块，看看市场下跌时组合大概会回撤多少。金额可以改成你自己的持仓。
        </p>
        <p className="text-xs text-muted-foreground">
          {isExample
            ? "当前使用示例组合；记录月度快照后会自动带入真实持仓。"
            : `当前使用 ${monthKey} 的持仓快照。`}
        </p>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {CATEGORY_KEYS.map((key) => (
          <div key={key} className="space-y-1.5">
            <label className={labelClass} htmlFor={`stress-${key}`}>
              {CATEGORY_LABELS[key]}（元）
            </label>
            <input
              id={`stress-${key}`}
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amounts[key]}
              onChange={(event) =>
                updateAmount(key, event.target.value)
              }
            />
          </div>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {SHOCK_FIELDS.map((field) => {
          const valueBp = shocks[field.key] ?? 0;
          return (
            <div key={field.key}>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor={`shock-${field.key}`}>
                  {field.label}
                </label>
                <span className="font-medium text-destructive">
                  {formatPercentFromBp(valueBp)}
                </span>
              </div>
              <input
                id={`shock-${field.key}`}
                type="range"
                min="-60"
                max="0"
                step="1"
                value={valueBp / 100}
                onChange={(event) =>
                  updateShock(field.key, Number(event.target.value))
                }
                className="mt-2 w-full"
                style={{ accentColor: "hsl(var(--primary))" }}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-6 rounded-xl bg-secondary p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">
              预计总回撤
            </p>
            <p className="mt-1 text-3xl font-semibold text-destructive">
              {drawdownPercent.toFixed(2)}%
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">
              预计亏损金额
            </p>
            <p className="mt-1 text-xl font-semibold text-destructive">
              <Money fen={result.totalImpactFen} />
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-1 text-xs text-muted-foreground">
          <div className="flex justify-between">
            <span>组合总值</span>
            <Money
              fen={result.totalValueFen}
              className="text-foreground"
            />
          </div>
          <div className="flex justify-between">
            <span>压力测试后总值</span>
            <Money
              fen={result.totalValueFen + result.totalImpactFen}
              className="text-foreground"
            />
          </div>
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border">
        <div className="grid grid-cols-4 gap-2 bg-secondary px-3 py-2 text-xs text-muted-foreground">
          <span>类别</span>
          <span className="text-right">当前</span>
          <span className="text-right">假设</span>
          <span className="text-right">影响</span>
        </div>
        {CATEGORY_KEYS.map((key) => {
          const item = byKey.get(key);
          if (!item) return null;
          return (
            <div
              key={key}
              className="grid grid-cols-4 gap-2 border-t px-3 py-2 text-xs"
            >
              <span>{CATEGORY_LABELS[key]}</span>
              <span className="text-right">
                <Money fen={item.currentFen} />
              </span>
              <span className="text-right text-muted-foreground">
                {formatPercentFromBp(item.shockBp)}
              </span>
              <span className="text-right text-destructive">
                <Money fen={item.impactFen} />
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={handleReset}
          className={secondaryButtonClass}
        >
          恢复默认情景
        </button>
      </div>
    </section>
  );
}
