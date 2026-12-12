"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Money } from "@/components/money";
import type { InsuranceDto } from "@/lib/settings/types";

import {
  cardClass,
  helperClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./form-ui";

interface InsuranceFormState {
  name: string;
  renewalMonthDay: string;
  annualPremiumYuan: string;
  note: string;
}

function formatMonthDay(value: string): string {
  const [month, day] = value.split("-");
  return `${Number(month)} 月 ${Number(day)} 日`;
}

export function InsuranceSection({
  reminders,
}: {
  reminders: InsuranceDto[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<InsuranceFormState>({
    name: "",
    renewalMonthDay: "",
    annualPremiumYuan: "",
    note: "",
  });
  const [pending, setPending] = useState(false);
  const [deletePendingId, setDeletePendingId] = useState<string | null>(
    null,
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function update(key: keyof InsuranceFormState, value: string) {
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
      const response = await fetch("/api/insurance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(data?.message ?? "添加失败，请稍后重试");
        return;
      }

      setForm({
        name: "",
        renewalMonthDay: "",
        annualPremiumYuan: "",
        note: "",
      });
      setMessage("提醒已添加");
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`确定删除「${name}」的续保提醒吗？`)) {
      return;
    }

    setDeletePendingId(id);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/insurance/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(data?.message ?? "删除失败，请稍后重试");
        return;
      }

      setMessage("提醒已删除");
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setDeletePendingId(null);
    }
  }

  return (
    <section className={cardClass}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">保险续保提醒</h2>
        <p className={helperClass}>
          在续保日期前 15 天，系统会随发薪日提醒一起推送。续保日期格式为「月-日」，例如 11-15。
        </p>
      </div>

      {reminders.length > 0 ? (
        <ul className="mt-5 divide-y">
          {reminders.map((reminder) => (
            <li
              key={reminder.id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">
                    {reminder.name}
                  </span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    每年 {formatMonthDay(reminder.renewalMonthDay)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  年保费：{" "}
                  {reminder.annualPremiumFen !== null ? (
                    <Money fen={reminder.annualPremiumFen} />
                  ) : (
                    "未填写"
                  )}
                  {reminder.note ? ` · ${reminder.note}` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleDelete(reminder.id, reminder.name)
                }
                disabled={deletePendingId === reminder.id}
                className={secondaryButtonClass}
              >
                {deletePendingId === reminder.id
                  ? "删除中..."
                  : "删除"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          还没有添加续保提醒。
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="mt-5 space-y-4 border-t pt-5"
      >
        <h3 className="text-sm font-semibold">添加一条提醒</h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="insurance-name">
              保险名称
            </label>
            <input
              id="insurance-name"
              className={inputClass}
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="例如：百万医疗险"
            />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="insurance-date">
              续保日期
            </label>
            <input
              id="insurance-date"
              className={inputClass}
              value={form.renewalMonthDay}
              onChange={(event) =>
                update("renewalMonthDay", event.target.value)
              }
              placeholder="例如：11-15"
            />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="insurance-premium">
              年保费（元，可选）
            </label>
            <input
              id="insurance-premium"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.annualPremiumYuan}
              onChange={(event) =>
                update("annualPremiumYuan", event.target.value)
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="insurance-note">
              备注（可选）
            </label>
            <input
              id="insurance-note"
              className={inputClass}
              value={form.note}
              onChange={(event) => update("note", event.target.value)}
              placeholder="例如：保证续保 20 年"
            />
          </div>
        </div>

        <p className={helperClass}>
          如需修改已有提醒，请先删除再重新添加。
        </p>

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
          {pending ? "添加中..." : "添加提醒"}
        </button>
      </form>
    </section>
  );
}
