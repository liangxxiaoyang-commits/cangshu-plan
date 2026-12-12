"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  cardClass,
  helperClass,
  primaryButtonClass,
} from "@/components/settings/form-ui";
import type { PortfolioAdvice } from "@/lib/ai/advice-schema";

export interface AdvisorHistoryItem {
  id: string;
  headline: string;
  createdAt: string;
}

const PRIORITY_LABELS = {
  high: "高优先级",
  medium: "中优先级",
  low: "低优先级",
} as const;

const PRIORITY_CLASSES = {
  high: "bg-destructive/10 text-destructive",
  medium: "bg-secondary text-foreground",
  low: "bg-secondary text-muted-foreground",
} as const;

export function AdvisorPanel({
  latestAdvice,
  history,
  monthKey,
}: {
  latestAdvice: PortfolioAdvice | null;
  history: AdvisorHistoryItem[];
  monthKey: string;
}) {
  const router = useRouter();
  const [advice, setAdvice] = useState<PortfolioAdvice | null>(
    latestAdvice,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerate() {
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/ai/advise", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        advice?: PortfolioAdvice;
      } | null;

      if (!response.ok || !data?.advice) {
        setError(data?.message ?? "诊断失败，请稍后重试");
        return;
      }

      setAdvice(data.advice);
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={helperClass}>
          AI 只读取已经算好的结果，不会修改设置、快照或持仓。每次生成都会记录历史。
        </p>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={pending}
          className={primaryButtonClass}
        >
          {pending
            ? "分析中..."
            : advice
              ? "重新生成诊断"
              : "生成本月诊断"}
        </button>
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {advice ? (
        <>
          <section className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">
                  配置健康分
                </p>
                <p className="mt-1 text-4xl font-semibold tracking-tight">
                  {Math.round(advice.healthScore)}
                  <span className="ml-1 text-base font-normal text-muted-foreground">
                    / 100
                  </span>
                </p>
              </div>
              <div className="max-w-md">
                <p className="text-sm text-muted-foreground">
                  {monthKey} 核心结论
                </p>
                <p className="mt-1 text-lg font-semibold leading-7">
                  {advice.headline}
                </p>
              </div>
            </div>

            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, advice.healthScore),
                  )}%`,
                }}
              />
            </div>

            <div className="mt-5 rounded-xl bg-secondary p-4">
              <p className="text-xs text-muted-foreground">
                本月默认立场
              </p>
              <p className="mt-1 text-sm leading-6">
                {advice.defaultStance}
              </p>
            </div>
          </section>

          <section className={cardClass}>
            <h2 className="text-lg font-semibold">行动清单</h2>
            <p className={helperClass}>
              每条建议都附带反方观点和失效条件，方便你判断是否真的值得做。
            </p>

            {advice.actionChecklist.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                本月没有需要额外执行的动作，按原政策继续即可。
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {advice.actionChecklist.map((item, index) => (
                  <div
                    key={`${index}-${item.title}`}
                    className="rounded-xl border p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          PRIORITY_CLASSES[item.priority]
                        }`}
                      >
                        {PRIORITY_LABELS[item.priority]}
                      </span>
                      <h3 className="text-sm font-semibold">
                        {item.title}
                      </h3>
                    </div>

                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      <span className="font-medium text-foreground">
                        依据：
                      </span>
                      {item.rationale}
                    </p>

                    <p className="mt-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                      <span className="font-medium">反方观点：</span>
                      {item.counterArgument}
                    </p>

                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      <span className="font-medium text-foreground">
                        失效条件：
                      </span>
                      {item.invalidationCondition}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {advice.riskAlerts.length > 0 ? (
            <section className={cardClass}>
              <h2 className="text-lg font-semibold">风险提醒</h2>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-muted-foreground">
                {advice.riskAlerts.map((alert) => (
                  <li key={alert} className="rounded-lg bg-secondary p-3">
                    {alert}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className={cardClass}>
            <h2 className="text-lg font-semibold">心态提示</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {advice.mindsetNote}
            </p>
          </section>

          <p className="text-xs leading-5 text-muted-foreground">
            {advice.disclaimer}
          </p>
        </>
      ) : (
        <section className={cardClass}>
          <p className="text-sm leading-6 text-muted-foreground">
            还没有生成过诊断。准备好本月快照后，点击「生成本月诊断」，AI
            会基于确定性的配置计算结果给出复盘建议。
          </p>
        </section>
      )}

      {history.length > 0 ? (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">历史诊断</h2>
          <ul className="mt-3 divide-y">
            {history.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString("zh-CN", {
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span className="flex-1 px-3">{item.headline}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
