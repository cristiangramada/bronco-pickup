import { NextResponse, type NextRequest } from "next/server";
import { getSiteUrl } from "@/config/env.public";
import { safeNextPath } from "@/domain/auth-rules";
import { getAuthGateway } from "@/server/session";

/**
 * PKCE fallback for email links that carry `?code=` (Supabase's default templates). The code is
 * useless without the verifier cookie set in the browser that started the flow, so a link scanner
 * cannot redeem it. This project's own templates link to /auth/confirm instead (token hash + button).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"), getSiteUrl());
  if (!code) return NextResponse.redirect(new URL("/sign-in?error=link", url.origin));
  try {
    await (await getAuthGateway()).exchangeCode(code);
  } catch {
    return NextResponse.redirect(new URL("/sign-in?error=link", url.origin));
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
