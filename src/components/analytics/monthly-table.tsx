"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";

import { Money } from "@/components/money";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/settings/form-ui";
import type { AnalyticsRow } from "@/lib/analytics/types";

function fenToYuan(fen: number): string {
  return (fen / 100).toFixed(2);
}

function escapeCsv(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function MonthlyTable({ rows }: { rows: AnalyticsRow[] }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function handleExportCsv() {
    const header = [
      "月份",
      "总资产（元）",
      "新增投入（元）",
      "当月盈亏（元）",
      "收益率（%）",
      "已执行",
      "可执行",
      "打卡率（%）",
    ];

    const lines = rows.map((row) => [
      row.monthKey,
      fenToYuan(row.totalValueFen),
      fenToYuan(row.newContributionFen),
      fenToYuan(row.profitFen),
      (row.returnBp / 100).toFixed(2),
      row.checkIn?.confirmed ?? "",
      row.checkIn?.total ?? "",
      row.checkIn?.rateBp !== null && row.checkIn?.rateBp !== undefined
        ? (row.checkIn.rateBp / 100).toFixed(1)
        : "",
    ]);

    const csv = `\uFEFF${[header, ...lines]
      .map((line) => line.map(escapeCsv).join(","))
      .join("\n")}`;

    downloadBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      `仓鼠计划-月度复盘-${today()}.csv`,
    );
  }

  async function handleBackup() {
    setPending(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/backup");
      if (!response.ok) {
        throw new Error("备份失败");
      }
      const text = await response.text();
      downloadBlob(
        new Blob([text], { type: "application/json;charset=utf-8" }),
        `仓鼠计划-完整备份-${today()}.json`,
      );
      setMessage("备份已下载");
    } catch {
      setError("备份失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  function handleRestoreClick() {
    fileInputRef.current?.click();
  }

  async function handleRestoreFile(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setMessage("");
    setError("");

    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setError("备份文件不是有效的 JSON");
      return;
    }

    if (
      !window.confirm(
        "恢复会用备份内容覆盖当前全部数据，且不可撤销。确定继续吗？",
      )
    ) {
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(data?.message ?? "恢复失败，请稍后重试");
        return;
      }

      setMessage("备份已恢复");
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">月度明细与备份</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            CSV 适合看表；JSON 是完整备份，可在换设备或误操作后恢复。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className={secondaryButtonClass}
          >
            导出 CSV
          </button>
          <button
            type="button"
            onClick={handleBackup}
            disabled={pending}
            className={secondaryButtonClass}
          >
            下载完整备份
          </button>
          <button
            type="button"
            onClick={handleRestoreClick}
            disabled={pending}
            className={secondaryButtonClass}
          >
            从备份恢复
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
        </div>
      </div>

      {message ? (
        <p className="mt-3 text-sm text-primary" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">月份</th>
              <th className="py-2 pr-3 text-right font-medium">
                总资产
              </th>
              <th className="py-2 pr-3 text-right font-medium">
                新增投入
              </th>
              <th className="py-2 pr-3 text-right font-medium">
                当月盈亏
              </th>
              <th className="py-2 pr-3 text-right font-medium">
                收益率
              </th>
              <th className="py-2 pr-3 text-right font-medium">
                打卡率
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.monthKey} className="border-b last:border-0">
                <td className="py-3 pr-3 font-medium">
                  {row.monthKey}
                </td>
                <td className="py-3 pr-3 text-right">
                  <Money fen={row.totalValueFen} />
                </td>
                <td className="py-3 pr-3 text-right text-muted-foreground">
                  <Money fen={row.newContributionFen} />
                </td>
                <td
                  className={`py-3 pr-3 text-right ${
                    row.profitFen >= 0
                      ? "text-primary"
                      : "text-destructive"
                  }`}
                >
                  <Money fen={row.profitFen} />
                </td>
                <td
                  className={`py-3 pr-3 text-right ${
                    row.returnBp >= 0
                      ? "text-primary"
                      : "text-destructive"
                  }`}
                >
                  {(row.returnBp / 100).toFixed(2)}%
                </td>
                <td className="py-3 pr-3 text-right text-muted-foreground">
                  {row.checkIn
                    ? `${row.checkIn.confirmed}/${row.checkIn.total}${
                        row.checkIn.rateBp !== null
                          ? `（${(row.checkIn.rateBp / 100).toFixed(0)}%）`
                          : ""
                      }`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        备份包含设置、政策版本、快照、建议、打卡、QDII
        监控、汇率缓存和保险提醒；恢复会覆盖当前全部数据。
      </p>
    </section>
  );
}
