import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, verifySession } from "@/lib/auth/session";

export async function middleware(request: NextRequest) {
  const pin = process.env.APP_ACCESS_PIN ?? "";
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const authenticated = await verifySession(pin, token);

  if (authenticated) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { _tag: "UnauthorizedError", message: "Authentication required" },
      { status: 401 },
    );
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("from", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!api/auth/login|api/cron|login|_next/static|_next/image|favicon.ico|icons|manifest.webmanifest).*)",
  ],
};
