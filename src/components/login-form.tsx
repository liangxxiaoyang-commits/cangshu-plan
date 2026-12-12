"use client";

import { useState, type FormEvent } from "react";

export function LoginForm({ redirectTo }: { redirectTo: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || pin.length < 6) return;

    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pin }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        setError(data?.message ?? "登录失败，请重试");
        return;
      }

      window.location.assign(redirectTo);
    } catch {
      setError("网络异常，请重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label
          htmlFor="pin"
          className="text-sm font-medium text-foreground"
        >
          访问 PIN
        </label>
        <input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          autoFocus
          maxLength={32}
          value={pin}
          onChange={(event) => setPin(event.target.value)}
          className="h-11 w-full rounded-lg border bg-background px-3 text-center text-lg tracking-[0.4em] outline-none transition focus:ring-2 focus:ring-ring"
          placeholder="至少 6 位"
        />
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || pin.length < 6}
        className="h-11 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "验证中..." : "进入驾驶舱"}
      </button>

      <p className="text-center text-xs text-muted-foreground">
        PIN 只保存在本地配置中，不会上传。
      </p>
    </form>
  );
}
