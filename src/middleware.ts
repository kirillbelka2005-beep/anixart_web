import { NextRequest, NextResponse } from "next/server";
import { token_cookie } from "@/lib/anixart/constants";

const public_paths = ["/login", "/manifest.webmanifest", "/sw.js", "/icon-192.png", "/icon-512.png"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/_next") ||
    public_paths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  ) {
    return NextResponse.next();
  }
  const token = request.cookies.get(token_cookie)?.value;
  if (pathname.startsWith("/api/")) {
    if (!token) {
      return NextResponse.json({ error: "Нужна авторизация" }, { status: 401 });
    }
    return NextResponse.next();
  }
  if (!token) {
    const login_url = new URL("/login", request.url);
    return NextResponse.redirect(login_url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
