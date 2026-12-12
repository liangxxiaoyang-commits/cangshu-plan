"use client";

import { useMemo, useState } from "react";

import { Money } from "@/components/money";
import {
  cardClass,
  helperClass,
  inputClass,
  labelClass,
} from "@/components/settings/form-ui";
import { planLumpSum } from "@/lib/finance/lump-sum";

const MONTH_OPTIONS = [1, 3, 6, 12] as const;

export function LumpSumCalculator() {
  const [amountYuan, setAmountYuan] = useState("50000");
  const [months, setMonths] = useState<number>(3);

  const amountFen = useMemo(() => {
    const number = Number(amountYuan);
    if (!Number.isFinite(number) || number < 0) return null;
    return Math.round(number * 100);
  }, [amountYuan]);

  const plan = useMemo(() => {
    if (amountFen === null) return null;
    try {
      return planLumpSum(amountFen, months);
    } catch {
      return null;
    }
  }, [amountFen, months]);

  return (
    <section className={cardClass}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">年终奖 / 大额资金分批</h2>
        <p className={helperClass}>
          把一笔钱拆成未来几个月投入，避免一次性买在阶段性高点。尾差会自动放入第 1 个月。
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <label className={labelClass} htmlFor="lump-sum-amount">
            总金额（元）
          </label>
          <input
            id="lump-sum-amount"
            className={inputClass}
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={amountYuan}
            onChange={(event) => setAmountYuan(event.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <span className={labelClass}>分几个月投入</span>
          <div className="flex flex-wrap gap-2">
            {MONTH_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setMonths(option)}
                className={`h-9 rounded-lg border px-3 text-sm transition ${
                  months === option
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:bg-secondary"
                }`}
              >
                {option} 个月
              </button>
            ))}
          </div>
        </div>
      </div>

      {plan ? (
        <div className="mt-5 space-y-3">
          <div className="rounded-xl bg-secondary p-4">
            <p className="text-sm text-muted-foreground">
              每月计划
            </p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">第 1 个月</p>
                <p className="mt-1 text-xl font-semibold">
                  <Money fen={plan.firstMonthFen} />
                </p>
              </div>
              {plan.months > 1 ? (
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">
                    第 2 个月起每月
                  </p>
                  <p className="mt-1 text-xl font-semibold">
                    <Money fen={plan.perMonthFen} />
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {plan.allocationsFen.map((fen, index) => (
              <div
                key={`${index}-${fen}`}
                className="rounded-lg border px-3 py-2 text-xs"
              >
                <p className="text-muted-foreground">
                  第 {index + 1} 个月
                </p>
                <p className="mt-1 font-medium">
                  <Money fen={fen} />
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t pt-3 text-sm">
            <span className="text-muted-foreground">合计</span>
            <Money
              fen={plan.allocationsFen.reduce(
                (sum, value) => sum + value,
                0,
              )}
              className="font-semibold"
            />
          </div>
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          请输入有效的总金额。
        </p>
      )}
    </section>
  );
}
