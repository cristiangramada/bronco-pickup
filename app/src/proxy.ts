import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isProtectedPath, signInHref } from "@/domain/auth-rules";
import { refreshSession, withSessionCookies } from "@/data/supabase-proxy";

/**
 * Runs before every page request: refreshes the Supabase session cookies and sends signed-out
 * visitors on protected routes to sign-in (keeping the intended path). This is an early, optimistic
 * redirect; each protected page re-validates the session on the server (src/server/session.ts) and
 * the database re-checks every write (RLS + RPCs).
 */
export async function proxy(request: NextRequest) {
  const { response, userId } = await refreshSession(request);
  const { pathname, search } = request.nextUrl;
  if (!userId && isProtectedPath(pathname)) {
    const target = new URL(signInHref(`${pathname}${search}`), request.url);
    return withSessionCookies(response, NextResponse.redirect(target));
  }
  return response;
}

export const config = {
  matcher: [
    // Pages only: skip static assets, image optimization, metadata files and health probes.
    "/((?!_next/static|_next/image|favicon\.ico|robots\.txt|sitemap\.xml|api/health|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
