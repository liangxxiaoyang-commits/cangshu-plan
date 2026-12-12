"use client";

import { useState } from "react";

import {
  helperClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/settings/form-ui";
import type { QdiiBoardItem } from "@/lib/market/qdii-fetcher";

function formatPrice(fen: number | null): string {
  if (fen === null) return "—";
  return (fen / 100).toFixed(2);
}

function formatPremium(bp: number | null): string {
  if (bp === null) return "待更新";
  return `${(bp / 100).toFixed(2)}%`;
}

function formatTime(iso: string | null): string {
  if (!iso) return "未更新";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "未更新";
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function QdiiBoard({
  initialItems,
}: {
  initialItems: QdiiBoardItem[];
}) {
  const [items, setItems] = useState<QdiiBoardItem[]>(initialItems);
  const [refreshing, setRefreshing] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [premiumInput, setPremiumInput] = useState("");
  const [limitInput, setLimitInput] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const highPremium = items.filter(
    (item) =>
      !item.stale &&
      item.premiumBp !== null &&
      item.premiumBp >= 300,
  );

  async function handleRefresh() {
    setRefreshing(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/market/qdii/refresh", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        items?: QdiiBoardItem[];
      } | null;

      if (!response.ok || !data?.items) {
        setError(data?.message ?? "刷新失败，请稍后重试");
        return;
      }

      setItems(data.items);
      setMessage("行情已刷新");
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setRefreshing(false);
    }
  }

  function startEdit(item: QdiiBoardItem) {
    setEditingId(item.id);
    setPremiumInput(
      item.premiumBp === null
        ? ""
        : (item.premiumBp / 100).toFixed(2),
    );
    setLimitInput(item.purchaseLimit ?? "");
    setMessage("");
    setError("");
  }

  async function handleSave(item: QdiiBoardItem) {
    const premiumPercent = Number(premiumInput);
    if (!Number.isFinite(premiumPercent)) {
      setError("请输入有效的溢价率");
      return;
    }

    setSavingId(item.id);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/market/qdii/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            premiumBp: Math.round(premiumPercent * 100),
            purchaseLimit: limitInput.trim() || null,
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        item?: QdiiBoardItem;
      } | null;

      if (!response.ok || !data?.item) {
        setError(data?.message ?? "保存失败，请稍后重试");
        return;
      }

      setItems((previous) =>
        previous.map((entry) =>
          entry.id === data.item?.id ? data.item : entry,
        ),
      );
      setEditingId(null);
      setMessage("已保存手动修正；该条不再自动刷新");
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={helperClass}>
            自动行情来自腾讯公开接口，3 秒超时；超过 72 小时未更新会标记过期。
          </p>
          {highPremium.length > 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              当前有 {highPremium.length} 只品种溢价超过 3%，注意不要追高。
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className={secondaryButtonClass}
        >
          {refreshing ? "刷新中..." : "刷新行情"}
        </button>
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

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
          暂无 QDII 监控项。
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((item) => {
            const editing = editingId === item.id;
            const high =
              item.premiumBp !== null && item.premiumBp >= 300;

            return (
              <div key={item.id} className="rounded-xl border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {item.name}
                      <span className="ml-2 font-normal text-muted-foreground">
                        {item.code}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.sourceType === "MANUAL"
                        ? "手动数据"
                        : "自动行情"}
                      {" · "}
                      {item.stale ? "数据已过期" : "数据正常"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      high
                        ? "bg-amber-100 text-amber-800"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {high ? "高溢价" : "关注中"}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                  <div>
                    <p>最新价</p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {formatPrice(item.lastPriceFen)}
                    </p>
                  </div>
                  <div>
                    <p>IOPV</p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {formatPrice(item.iopvFen)}
                    </p>
                  </div>
                  <div>
                    <p>溢价率</p>
                    <p
                      className={`mt-1 text-sm font-semibold ${
                        high ? "text-amber-700" : "text-foreground"
                      }`}
                    >
                      {formatPremium(item.premiumBp)}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs text-muted-foreground">
                  更新于 {formatTime(item.dataAsof)}
                  {item.purchaseLimit
                    ? ` · 限购：${item.purchaseLimit}`
                    : ""}
                </p>

                {editing ? (
                  <div className="mt-3 space-y-2 rounded-lg bg-secondary p-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">
                          溢价率（%）
                        </label>
                        <input
                          className={inputClass}
                          type="number"
                          step="0.01"
                          value={premiumInput}
                          onChange={(event) =>
                            setPremiumInput(event.target.value)
                          }
                          placeholder="例如 3.50"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">
                          限购说明
                        </label>
                        <input
                          className={inputClass}
                          value={limitInput}
                          onChange={(event) =>
                            setLimitInput(event.target.value)
                          }
                          placeholder="例如：单日限购 100 元"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleSave(item)}
                        disabled={savingId === item.id}
                        className={primaryButtonClass}
                      >
                        {savingId === item.id ? "保存中..." : "保存修正"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className={secondaryButtonClass}
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="mt-3 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    手动修正溢价 / 限购
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs leading-5 text-muted-foreground">
        手动修正后会标记为“手动数据”，自动刷新不会覆盖它。若想恢复自动，需要在数据库把该条改回自动。
      </p>
    </div>
  );
}
