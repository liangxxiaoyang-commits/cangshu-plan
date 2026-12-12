"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

import { Money } from "@/components/money";
import {
  cardClass,
  helperClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/settings/form-ui";
import {
  CURRENCIES,
  convertToCnyFen,
  type Currency,
} from "@/lib/finance/fx";
import {
  CATEGORY_KEYS,
  CATEGORY_LABELS,
  type CategoryKey,
} from "@/lib/finance/rebalance";
import type { ParsedHoldingItem } from "@/lib/ai/holding-schema";
import type {
  RecordFxDto,
  RecordItemDto,
} from "@/lib/record/types";

import { ScreenshotImport } from "./screenshot-import";

const CURRENCY_LABELS: Record<Currency, string> = {
  CNY: "人民币",
  USD: "美元",
  HKD: "港币",
};

const FX_SOURCE_LABELS: Record<string, string> = {
  LIVE: "自动获取",
  CACHE: "本地缓存",
  MANUAL: "手动更新",
  FALLBACK: "参考值",
};

interface RowState {
  key: string;
  categoryKey: CategoryKey;
  name: string;
  platform: string;
  currency: Currency;
  amountYuan: string;
}

let rowCounter = 0;

function newRow(categoryKey: CategoryKey = "cash"): RowState {
  rowCounter += 1;
  return {
    key: `new-${Date.now()}-${rowCounter}`,
    categoryKey,
    name: "",
    platform: "",
    currency: "CNY",
    amountYuan: "",
  };
}

function toRow(item: RecordItemDto): RowState {
  const categoryKey = (CATEGORY_KEYS as readonly string[]).includes(
    item.categoryKey,
  )
    ? (item.categoryKey as CategoryKey)
    : "cash";
  const currency = (CURRENCIES as readonly string[]).includes(
    item.currency,
  )
    ? (item.currency as Currency)
    : "CNY";

  return {
    key: item.id,
    categoryKey,
    name: item.name,
    platform: item.platform,
    currency,
    amountYuan: item.amountYuan,
  };
}

function parseAmountFen(value: string): number {
  const text = value.trim();
  if (!text) return 0;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number * 100);
}

export function RecordForm({
  latest,
  fx: initialFx,
  monthlyBudgetFen,
  defaultMonthKey,
}: {
  latest: { monthKey: string; items: RecordItemDto[] } | null;
  fx: RecordFxDto;
  monthlyBudgetFen: number;
  defaultMonthKey: string;
}) {
  const router = useRouter();
  const initialRows = useMemo<RowState[]>(() => {
    if (latest && latest.items.length > 0) {
      return latest.items.map(toRow);
    }
    return [newRow()];
  }, [latest]);

  const [monthKey, setMonthKey] = useState(defaultMonthKey);
  const [contributionYuan, setContributionYuan] = useState(
    (monthlyBudgetFen / 100).toFixed(2),
  );
  const [rows, setRows] = useState<RowState[]>(initialRows);
  const [fx, setFx] = useState<RecordFxDto>(initialFx);
  const [usdInput, setUsdInput] = useState(
    (initialFx.rates.USD / 10_000).toFixed(4),
  );
  const [hkdInput, setHkdInput] = useState(
    (initialFx.rates.HKD / 10_000).toFixed(4),
  );
  const [pending, setPending] = useState(false);
  const [fxPending, setFxPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const calculatedRows = useMemo(
    () =>
      rows.map((row) => {
        const amountFen = parseAmountFen(row.amountYuan);
        let convertedFen = 0;
        if (amountFen > 0) {
          try {
            convertedFen = convertToCnyFen(
              amountFen,
              row.currency,
              fx.rates,
            );
          } catch {
            convertedFen = 0;
          }
        }
        return { ...row, amountFen, convertedFen };
      }),
    [rows, fx.rates],
  );

  const categoryTotals = useMemo(() => {
    const totals = Object.fromEntries(
      CATEGORY_KEYS.map((key) => [key, 0]),
    ) as Record<CategoryKey, number>;
    for (const row of calculatedRows) {
      totals[row.categoryKey] += row.convertedFen;
    }
    return totals;
  }, [calculatedRows]);

  const totalValueFen = useMemo(
    () =>
      CATEGORY_KEYS.reduce(
        (sum, key) => sum + categoryTotals[key],
        0,
      ),
    [categoryTotals],
  );

  const fxDate = new Date(fx.dataAsof);
  const fxDateText =
    Number.isNaN(fxDate.getTime()) || fxDate.getTime() <= 0
      ? "未知（请手动核对）"
      : fxDate.toLocaleString("zh-CN");

  function updateRow<K extends keyof RowState>(
    key: string,
    field: K,
    value: RowState[K],
  ) {
    setRows((previous) =>
      previous.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );
    setMessage("");
    setError("");
  }

  function handleAddRow() {
    setRows((previous) => [...previous, newRow()]);
  }

  function handleRemoveRow(key: string) {
    setRows((previous) => previous.filter((row) => row.key !== key));
    setMessage("");
    setError("");
  }

  function handleResetLastMonth() {
    if (!latest) return;
    setRows(latest.items.map(toRow));
    setMonthKey(defaultMonthKey);
    setMessage(`已重新载入 ${latest.monthKey} 的持仓`);
    setError("");
  }

  async function handleUpdateFx() {
    setFxPending(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/market/fx", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          usdCny: Number(usdInput),
          hkdCny: Number(hkdInput),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        fx?: RecordFxDto;
      } | null;

      if (!response.ok || !data?.fx) {
        setError(data?.message ?? "更新汇率失败，请稍后重试");
        return;
      }

      setFx(data.fx);
      setUsdInput((data.fx.rates.USD / 10_000).toFixed(4));
      setHkdInput((data.fx.rates.HKD / 10_000).toFixed(4));
      setMessage("汇率已更新");
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setFxPending(false);
    }
  }

  function handleScreenshotImport(items: ParsedHoldingItem[]) {
    const importedRows: RowState[] = items.map((item, index) => ({
      key: `ai-${Date.now()}-${index}`,
      categoryKey: item.categoryKey,
      name: item.name,
      platform: item.platform ?? "",
      currency: item.currency,
      amountYuan: item.amountYuan.toFixed(2),
    }));

    setRows((previous) => {
      const meaningful = previous.filter(
        (row) =>
          row.name.trim().length > 0 ||
          row.amountYuan.trim().length > 0,
      );
      return [...meaningful, ...importedRows];
    });
    setMessage("识别结果已填入表单，请核对后保存快照");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
      setError("月份格式应为 YYYY-MM，例如 2026-12");
      setPending(false);
      return;
    }

    const validRows = calculatedRows.filter(
      (row) => row.name.trim().length > 0 && row.amountFen > 0,
    );

    if (validRows.length === 0) {
      setError("请至少填写一项资产名称和金额");
      setPending(false);
      return;
    }

    try {
      const response = await fetch("/api/snapshots", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          monthKey,
          newContributionYuan: contributionYuan,
          fxAsof: fx.dataAsof,
          fxRates: fx.rates,
          items: validRows.map((row) => ({
            categoryKey: row.categoryKey,
            name: row.name.trim(),
            platform: row.platform.trim(),
            currency: row.currency,
            amountYuan: row.amountYuan,
          })),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        warning?: string | null;
        summary?: string | null;
      } | null;

      if (!response.ok) {
        setError(data?.message ?? "保存失败，请稍后重试");
        return;
      }

      if (data?.warning) {
        setMessage(data.warning);
        return;
      }

      router.push("/");
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  const sourceLabel = FX_SOURCE_LABELS[fx.source] ?? fx.source;
  const isEditingCurrent = latest?.monthKey === defaultMonthKey;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <section className={cardClass}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="snapshot-month">
              月份
            </label>
            <input
              id="snapshot-month"
              className={inputClass}
              value={monthKey}
              onChange={(event) => setMonthKey(event.target.value)}
              placeholder="例如 2026-12"
            />
            <p className={helperClass}>
              同一个月再次保存会覆盖该月快照，并重新生成建议。
            </p>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="new-contribution">
              本月新增投入（元）
            </label>
            <input
              id="new-contribution"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={contributionYuan}
              onChange={(event) =>
                setContributionYuan(event.target.value)
              }
            />
            <p className={helperClass}>
              发薪日后准备投入的金额；填 0 表示本月不新增。
            </p>
          </div>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          {latest
            ? isEditingCurrent
              ? `已载入 ${latest.monthKey} 的本月快照，可直接修改。`
              : `已复制 ${latest.monthKey} 的 ${latest.items.length} 项持仓。`
            : "还没有历史快照，从空白开始录入。"}
        </p>
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">汇率</h2>
            <p className={helperClass}>
              折合人民币会按这里的汇率计算；数据更新于 {fxDateText}。
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs ${
              fx.stale
                ? "bg-destructive/10 text-destructive"
                : "bg-secondary text-muted-foreground"
            }`}
          >
            {sourceLabel}
            {fx.stale ? " · 可能过期" : ""}
          </span>
        </div>

        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <p className="text-muted-foreground">
            1 美元 ≈{" "}
            <span className="font-medium text-foreground">
              {(fx.rates.USD / 10_000).toFixed(4)}
            </span>{" "}
            元
          </p>
          <p className="text-muted-foreground">
            1 港币 ≈{" "}
            <span className="font-medium text-foreground">
              {(fx.rates.HKD / 10_000).toFixed(4)}
            </span>{" "}
            元
          </p>
        </div>

        {fx.warning ? (
          <p className="mt-3 rounded-lg bg-destructive/10 p-3 text-xs leading-5 text-destructive">
            {fx.warning}
          </p>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="usd-rate">
              美元兑人民币
            </label>
            <input
              id="usd-rate"
              className={inputClass}
              type="number"
              min="0"
              step="0.0001"
              inputMode="decimal"
              value={usdInput}
              onChange={(event) => setUsdInput(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="hkd-rate">
              港币兑人民币
            </label>
            <input
              id="hkd-rate"
              className={inputClass}
              type="number"
              min="0"
              step="0.0001"
              inputMode="decimal"
              value={hkdInput}
              onChange={(event) => setHkdInput(event.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={handleUpdateFx}
            disabled={fxPending}
            className={secondaryButtonClass}
          >
            {fxPending ? "更新中..." : "更新汇率"}
          </button>
        </div>
        <p className={helperClass}>
          如果自动汇率不正确，可以手动修改；保存快照时会使用这里的数值。
        </p>
      </section>

      <ScreenshotImport onImport={handleScreenshotImport} />

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">持仓明细</h2>
            <p className={helperClass}>
              金额填原币；系统会按上面的汇率折算成人民币。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {latest ? (
              <button
                type="button"
                onClick={handleResetLastMonth}
                className={secondaryButtonClass}
              >
                重新复制上次持仓
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleAddRow}
              className={secondaryButtonClass}
            >
              添加一项
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {calculatedRows.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              还没有资产，点击「添加一项」开始。
            </p>
          ) : null}

          {calculatedRows.map((row) => (
            <div key={row.key} className="rounded-xl border p-3">
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">
                    类别
                  </label>
                  <select
                    className={inputClass}
                    value={row.categoryKey}
                    onChange={(event) =>
                      updateRow(
                        row.key,
                        "categoryKey",
                        event.target.value as CategoryKey,
                      )
                    }
                  >
                    {CATEGORY_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {CATEGORY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-3">
                  <label className="text-xs text-muted-foreground">
                    名称
                  </label>
                  <input
                    className={inputClass}
                    value={row.name}
                    onChange={(event) =>
                      updateRow(row.key, "name", event.target.value)
                    }
                    placeholder="例如：纳指ETF联接"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">
                    平台
                  </label>
                  <input
                    className={inputClass}
                    value={row.platform}
                    onChange={(event) =>
                      updateRow(
                        row.key,
                        "platform",
                        event.target.value,
                      )
                    }
                    placeholder="可选"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">
                    币种
                  </label>
                  <select
                    className={inputClass}
                    value={row.currency}
                    onChange={(event) =>
                      updateRow(
                        row.key,
                        "currency",
                        event.target.value as Currency,
                      )
                    }
                  >
                    {CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>
                        {CURRENCY_LABELS[currency]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">
                    金额（原币）
                  </label>
                  <input
                    className={inputClass}
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={row.amountYuan}
                    onChange={(event) =>
                      updateRow(
                        row.key,
                        "amountYuan",
                        event.target.value,
                      )
                    }
                    placeholder="0.00"
                  />
                </div>

                <div className="flex items-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(row.key)}
                    className="h-10 w-full rounded-lg border text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground sm:w-auto sm:px-2"
                  >
                    删除
                  </button>
                </div>
              </div>

              <p className="mt-2 text-xs text-muted-foreground">
                折合人民币：{" "}
                <Money
                  fen={row.convertedFen}
                  className="font-medium text-foreground"
                />
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_KEYS.map((key) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-lg bg-secondary px-3 py-2 text-xs"
            >
              <span className="text-muted-foreground">
                {CATEGORY_LABELS[key]}
              </span>
              <Money
                fen={categoryTotals[key]}
                className="font-medium text-foreground"
              />
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
          <span className="text-muted-foreground">合计市值</span>
          <Money
            fen={totalValueFen}
            className="text-base font-semibold"
          />
        </div>
      </section>

      {message ? (
        <p className="text-sm text-primary" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className={primaryButtonClass}
      >
        {pending ? "保存中..." : "保存快照并生成本月建议"}
      </button>
    </form>
  );
}
