import { NextResponse } from "next/server";

import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSession,
} from "@/lib/auth/session";

export async function POST(request: Request) {
  const configuredPin = process.env.APP_ACCESS_PIN;
  if (!configuredPin || configuredPin.length < 6) {
    return NextResponse.json(
      { message: "服务端未配置 APP_ACCESS_PIN（至少 6 位）" },
      { status: 503 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { message: "请求格式错误" },
      { status: 400 },
    );
  }

  const submittedPin =
    typeof payload === "object" && payload !== null && "pin" in payload
      ? String((payload as { pin?: unknown }).pin ?? "")
      : "";

  if (submittedPin !== configuredPin) {
    return NextResponse.json(
      { message: "PIN 不正确" },
      { status: 401 },
    );
  }

  const token = await signSession(configuredPin);
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  return response;
}
