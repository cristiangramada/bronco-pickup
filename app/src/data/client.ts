import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PublicSupabaseConfig } from "@/config/env.public";
import type { Database } from "./database.types";

/**
 * Typed Supabase client used by the adapters in src/data. Always created with the browser-safe
 * publishable key; the database decides what the caller may do from the session's JWT (RLS + RPCs).
 * Cookie-based session handling for Next.js is added in Stage 3 (@supabase/ssr) and will produce the
 * same DataClient type. The secret key is never used here.
 */
export type DataClient = SupabaseClient<Database>;

export function createDataClient(config: PublicSupabaseConfig, options: { accessToken?: string } = {}): DataClient {
  return createClient<Database>(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(options.accessToken ? { global: { headers: { Authorization: `Bearer ${options.accessToken}` } } } : {}),
  });
}
