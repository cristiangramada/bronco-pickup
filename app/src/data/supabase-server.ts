import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { readPublicSupabaseConfig } from "@/config/env.public";
import { AppError } from "@/application/errors";
import type { DataClient } from "./client";
import type { Database } from "./database.types";

/**
 * Cookie-based Supabase client for Server Components, Server Actions and Route Handlers
 * (@supabase/ssr). Uses the publishable key and the caller's own session cookies, so every query
 * runs under RLS as that user. The session is refreshed by src/proxy.ts; Server Components cannot
 * write cookies, so a write attempted there is ignored (Server Actions and Route Handlers can).
 */
export async function createServerDataClient(): Promise<DataClient> {
  const config = readPublicSupabaseConfig();
  if (!config.ok) throw new AppError("UNAVAILABLE", "Accounts are unavailable right now. Try again shortly.");
  const cookieStore = await cookies();
  return createServerClient<Database>(config.value.NEXT_PUBLIC_SUPABASE_URL, config.value.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component render: cookies are read-only there. The proxy refreshes them.
        }
      },
    },
  });
}
