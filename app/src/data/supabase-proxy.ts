import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readPublicSupabaseConfig } from "@/config/env.public";
import type { Database } from "./database.types";

/**
 * Session refresh for the request proxy (src/proxy.ts), following the @supabase/ssr pattern:
 * refreshed auth cookies are written to both the forwarded request and the response, and the
 * no-store cache headers the library supplies are applied so a CDN never caches one user's cookies
 * for another.
 *
 * getClaims() verifies the access token's signature (asymmetric keys, checked against the project's
 * JWKS) and refreshes an expired one. It is an optimistic check only: pages and actions still validate
 * the session with the Auth server before showing private data or writing.
 */
export async function refreshSession(request: NextRequest): Promise<{ response: NextResponse; userId: string | null }> {
  let response = NextResponse.next({ request });
  const config = readPublicSupabaseConfig();
  if (!config.ok) return { response, userId: null };

  const supabase = createServerClient<Database>(config.value.NEXT_PUBLIC_SUPABASE_URL, config.value.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getClaims();
    userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  } catch {
    userId = null;
  }
  return { response, userId };
}

/** Copy refreshed auth cookies onto a redirect so a refresh is never lost. */
export function withSessionCookies(from: NextResponse, to: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) to.cookies.set(cookie);
  const cacheControl = from.headers.get("cache-control");
  if (cacheControl) to.headers.set("cache-control", cacheControl);
  return to;
}
