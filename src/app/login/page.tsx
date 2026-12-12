import type { Metadata } from "next";

import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = {
  title: "登录",
};

function sanitizeRedirect(
  value: string | string[] | undefined,
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.startsWith("/login") ||
    candidate.includes("\\")
  ) {
    return "/";
  }
  return candidate;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const params = await searchParams;
  const redirectTo = sanitizeRedirect(params.from);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-background via-background to-secondary px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-sm">
        <div className="mb-6 space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-primary-foreground">
            仓
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            仓鼠计划
          </h1>
          <p className="text-sm text-muted-foreground">
            输入访问 PIN 进入你的资产驾驶舱
          </p>
        </div>
        <LoginForm redirectTo={redirectTo} />
      </div>
    </main>
  );
}
