import { NextRequest, NextResponse } from "next/server";
import { DASHBOARD_COOKIE, DASHBOARD_TOKEN_ENV, decideDashboardAccess } from "@/lib/dashboard-auth";

export async function middleware(req: NextRequest) {
  const decision = await decideDashboardAccess({
    method: req.method,
    pathname: req.nextUrl.pathname,
    hostname: req.nextUrl.hostname,
    authorization: req.headers.get("authorization"),
    cookie: req.headers.get("cookie"),
    queryToken: req.nextUrl.searchParams.get("token"),
  });

  if (decision.action === "allow") return NextResponse.next();

  if (decision.action === "set-cookie") {
    const clean = req.nextUrl.clone();
    clean.searchParams.delete("token");
    const res = NextResponse.redirect(clean);
    res.cookies.set(DASHBOARD_COOKIE, process.env[DASHBOARD_TOKEN_ENV] ?? "", {
      httpOnly: true,
      secure: req.nextUrl.protocol === "https:",
      sameSite: "strict",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  }

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return new NextResponse("Unauthorized", { status: 401 });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
