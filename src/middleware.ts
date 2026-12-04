import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "garage_session";
const publicPaths = ["/login", "/setup", "/checkin"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/demo") ||
    pathname.endsWith(".svg") ||
    pathname.startsWith("/api/auth")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE)?.value;
  const fromEnv = process.env.AUTH_SECRET?.trim();
  const secret = new TextEncoder().encode(
    fromEnv ||
      (process.env.DATABASE_URL?.trim()
        ? ""
        : "local-demo-only-not-for-production"),
  );
  if (!fromEnv && process.env.DATABASE_URL?.trim()) {
    return new NextResponse("AUTH_SECRET fehlt", { status: 500 });
  }

  let valid = false;
  if (token) {
    try {
      await jwtVerify(token, secret);
      valid = true;
    } catch {
      valid = false;
    }
  }

  const isPublic = publicPaths.some((p) => pathname.startsWith(p));
  if (!valid && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (valid && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/heute";
    return NextResponse.redirect(url);
  }
  if (valid && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/heute";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.png$).*)"],
};
