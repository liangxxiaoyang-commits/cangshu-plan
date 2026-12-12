"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { PolicyDto } from "@/lib/settings/types";
import { formatPercentInput } from "@/lib/settings/validation";

import {
  cardClass,
  helperClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "./form-ui";

interface FormState {
  cash: string;
  fixedIncome: string;
  globalEquity: string;
  gold: string;
  reason: string;
}

export function PolicyForm({ policy }: { policy: PolicyDto | null }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => ({
    cash: policy ? formatPercentInput(policy.targetsBp.cash) : "15",
    fixedIncome: policy
      ? formatPercentInput(policy.targetsBp.fixed_income)
      : "35",
    globalEquity: policy
      ? formatPercentInput(policy.targetsBp.global_equity)
      : "35",
    gold: policy
      ? formatPercentInput(policy.targetsBp.gold)
      : "15",
    reason: "",
  }));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const totalPercent = (
    ["cash", "fixedIncome", "globalEquity", "gold"] as const
  ).reduce((sum, key) => sum + (Number(form[key]) || 0), 0);
  const totalValid = Math.abs(totalPercent - 100) < 0.001;

  function update(key: keyof FormState, value: string) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setMessage("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!totalValid) {
      setError("四项比例合计必须等于 100%");
      return;
    }

    setPending(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/policy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cashPercent: form.cash,
          fixedIncomePercent: form.fixedIncome,
          globalEquityPercent: form.globalEquity,
          goldPercent: form.gold,
          reason: form.reason,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        versionNumber?: number;
      } | null;

      if (!response.ok) {
        setError(data?.message ?? "保存失败，请稍后重试");
        return;
      }

      setMessage(
        `已保存为第 ${data?.versionNumber ?? "新"} 版，首页下次打开时会按新比例生成建议。`,
      );
      setForm((previous) => ({ ...previous, reason: "" }));
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={cardClass}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">目标配置比例</h2>
        <p className={helperClass}>
          四类资产的目标占比，合计必须等于 100%。这个比例是你的长期规则，不建议频繁修改。
        </p>
        {policy ? (
          <p className="pt-1 text-xs text-muted-foreground">
            当前生效：第 {policy.versionNumber} 版 ·{" "}
            {new Date(policy.createdAt).toLocaleDateString("zh-CN")}{" "}
            · 修改原因：{policy.reason}
          </p>
        ) : (
          <p className="pt-1 text-xs text-muted-foreground">
            还没有目标配置，保存后会创建第 1 版。
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { key: "cash", label: "现金 / 货币基金" },
            { key: "fixedIncome", label: "债券" },
            { key: "globalEquity", label: "全球权益" },
            { key: "gold", label: "黄金" },
          ].map((field) => (
            <div key={field.key} className="space-y-1.5">
              <label
                className={labelClass}
                htmlFor={`target-${field.key}`}
              >
                {field.label}
              </label>
              <div className="relative">
                <input
                  id={`target-${field.key}`}
                  className={`${inputClass} pr-8`}
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  inputMode="decimal"
                  value={form[field.key as keyof FormState]}
                  onChange={(event) =>
                    update(
                      field.key as keyof FormState,
                      event.target.value,
                    )
                  }
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  %
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-secondary px-3 py-2 text-sm">
          <span className="text-muted-foreground">四项合计</span>
          <span
            className={
              totalValid
                ? "font-semibold text-primary"
                : "font-semibold text-destructive"
            }
          >
            {totalPercent.toFixed(2).replace(/\.?0+$/, "")}%
          </span>
        </div>

        <div className="space-y-1.5">
          <label className={labelClass} htmlFor="policy-reason">
            修改原因（必填）
          </label>
          <textarea
            id="policy-reason"
            className="min-h-[72px] w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-ring"
            value={form.reason}
            onChange={(event) => update("reason", event.target.value)}
            placeholder="例如：年底降低权益比例，增加债券"
          />
          <p className={helperClass}>
            保存后会生成新版本，旧版本仍会保留，方便以后复盘。
          </p>
        </div>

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
          disabled={pending || !totalValid}
          className={primaryButtonClass}
        >
          {pending ? "保存中..." : "保存为新版本"}
        </button>
      </form>
    </section>
  );
}
