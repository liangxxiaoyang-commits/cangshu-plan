"use client";

import { useState } from "react";

import {
  helperClass,
  primaryButtonClass,
} from "@/components/settings/form-ui";

interface ChannelResult {
  channel: string;
  label: string;
  ok: boolean;
  error?: string;
}

export function TestPushButton() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleTest() {
    setPending(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/notify/test", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        results?: ChannelResult[];
      } | null;

      if (!response.ok) {
        const failed = data?.results?.find((item) => !item.ok);
        setError(
          data?.message ??
            failed?.error ??
            "发送失败，请检查推送配置",
        );
        return;
      }

      const labels =
        data?.results
          ?.filter((item) => item.ok)
          .map((item) => item.label)
          .join("、") ?? "";
      setMessage(
        labels ? `已发送：${labels}` : "发送成功",
      );
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={handleTest}
        disabled={pending}
        className={primaryButtonClass}
      >
        {pending ? "发送中..." : "发送测试推送"}
      </button>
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
      <p className={helperClass}>
        会发送到已配置的推送通道；未配置的通道会自动跳过。
      </p>
    </div>
  );
}
