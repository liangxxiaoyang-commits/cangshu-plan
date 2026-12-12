"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type {
  AiKeyStatus,
  SettingsDto,
} from "@/lib/settings/types";
import { formatFenInput } from "@/lib/settings/validation";

import {
  cardClass,
  helperClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  selectClass,
} from "./form-ui";

interface FormState {
  monthlyBudgetYuan: string;
  monthlyExpenseYuan: string;
  emergencyTargetMonth: string;
  paydayOfMonth: string;
  emergencyMode: string;
  cashOverflowStrategy: string;
  minTradeYuan: string;
  aiProvider: string;
  aiModel: string;
}

const AI_PROVIDER_LABELS: Record<string, string> = {
  openrouter: "OpenRouter（推荐）",
  google: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
};

export function SettingsForm({
  settings,
  aiKeys,
}: {
  settings: SettingsDto;
  aiKeys: AiKeyStatus[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    monthlyBudgetYuan: formatFenInput(settings.monthlyBudgetFen),
    monthlyExpenseYuan: formatFenInput(settings.monthlyExpenseFen),
    emergencyTargetMonth: String(settings.emergencyTargetMonth),
    paydayOfMonth: String(settings.paydayOfMonth),
    emergencyMode: settings.emergencyMode,
    cashOverflowStrategy: settings.cashOverflowStrategy,
    minTradeYuan: formatFenInput(settings.minTradeFen),
    aiProvider: settings.aiProvider,
    aiModel: settings.aiModel,
  });
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function update<K extends keyof FormState>(
    key: K,
    value: FormState[K],
  ) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setMessage("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(data?.message ?? "保存失败，请稍后重试");
        return;
      }

      setMessage("设置已保存");
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <section className={cardClass}>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">每月计划与应急金</h2>
          <p className={helperClass}>
            这些数字用于计算每月该投入多少，以及应急金需要准备多久。
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="monthly-budget">
              每月可投资金额（元）
            </label>
            <input
              id="monthly-budget"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.monthlyBudgetYuan}
              onChange={(event) =>
                update("monthlyBudgetYuan", event.target.value)
              }
            />
            <p className={helperClass}>
              发薪日后准备投入的总金额。
            </p>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="monthly-expense">
              每月基本开支（元）
            </label>
            <input
              id="monthly-expense"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.monthlyExpenseYuan}
              onChange={(event) =>
                update("monthlyExpenseYuan", event.target.value)
              }
            />
            <p className={helperClass}>
              用来计算应急金能支撑几个月。
            </p>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="emergency-months">
              应急金目标（个月）
            </label>
            <input
              id="emergency-months"
              className={inputClass}
              type="number"
              min="1"
              max="24"
              step="1"
              value={form.emergencyTargetMonth}
              onChange={(event) =>
                update("emergencyTargetMonth", event.target.value)
              }
            />
            <p className={helperClass}>建议准备 6 个月。</p>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="payday">
              每月发薪日
            </label>
            <input
              id="payday"
              className={inputClass}
              type="number"
              min="1"
              max="31"
              step="1"
              value={form.paydayOfMonth}
              onChange={(event) =>
                update("paydayOfMonth", event.target.value)
              }
            />
            <p className={helperClass}>
              每月几号；没有这个日期的月份按月末提醒。
            </p>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="emergency-mode">
              应急金没满时
            </label>
            <select
              id="emergency-mode"
              className={selectClass}
              value={form.emergencyMode}
              onChange={(event) =>
                update("emergencyMode", event.target.value)
              }
            >
              <option value="PROPORTIONAL">
                按目标比例同步定投（更均衡）
              </option>
              <option value="STRICT">
                优先补满应急金（更稳）
              </option>
            </select>
            <p className={helperClass}>
              选择“优先补满”时，应急金没满之前不会买其他资产。
            </p>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="cash-overflow">
              应急金达到上限后
            </label>
            <select
              id="cash-overflow"
              className={selectClass}
              value={form.cashOverflowStrategy}
              onChange={(event) =>
                update(
                  "cashOverflowStrategy",
                  event.target.value,
                )
              }
            >
              <option value="PROPORTIONAL">
                按其他资产的目标比例分配
              </option>
              <option value="FIXED_INCOME">全部买入债券</option>
            </select>
            <p className={helperClass}>
              应急金封顶后，新投入不再放进货币基金。
            </p>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className={labelClass} htmlFor="min-trade">
              单笔最小买入金额（元）
            </label>
            <input
              id="min-trade"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.minTradeYuan}
              onChange={(event) =>
                update("minTradeYuan", event.target.value)
              }
            />
            <p className={helperClass}>
              低于这个金额的零碎建议会自动合并，避免很多小额操作。
            </p>
          </div>
        </div>
      </section>

      <section className={cardClass}>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">AI 配置</h2>
          <p className={helperClass}>
            密钥只放在部署环境里，页面不会显示密钥内容。
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="ai-provider">
              AI 服务商
            </label>
            <select
              id="ai-provider"
              className={selectClass}
              value={form.aiProvider}
              onChange={(event) =>
                update("aiProvider", event.target.value)
              }
            >
              {Object.entries(AI_PROVIDER_LABELS).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="ai-model">
              模型名称
            </label>
            <input
              id="ai-model"
              className={inputClass}
              value={form.aiModel}
              onChange={(event) =>
                update("aiModel", event.target.value)
              }
              placeholder="例如 google/gemini-2.5-flash"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {aiKeys.map((item) => (
            <span
              key={item.provider}
              className={`rounded-full px-2.5 py-1 text-xs ${
                item.configured
                  ? "bg-secondary text-primary"
                  : "bg-secondary text-muted-foreground"
              }`}
            >
              {item.label}：{item.configured ? "已配置" : "未配置"}
            </span>
          ))}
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
        {pending ? "保存中..." : "保存设置"}
      </button>
    </form>
  );
}
