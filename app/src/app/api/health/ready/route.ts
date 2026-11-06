import { connection } from "next/server";
import { readPublicSupabaseConfig } from "@/config/env.public";
import { createDataClient } from "@/data/client";
import { createHealthProbe } from "@/data/health";

/**
 * Readiness: Supabase is configured and the database answers a round-trip (public.health_check()
 * with the publishable key, 2 s timeout). Never echoes configuration values or error details.
 */
export async function GET() {
  await connection();
  const supabase = readPublicSupabaseConfig();
  const database = supabase.ok ? await createHealthProbe(createDataClient(supabase.value)).checkDatabase() : "not_checked";
  const ready = supabase.ok && database === "ok";
  return Response.json(
    {
      data: {
        status: ready ? "ready" : "not_ready",
        checks: {
          supabase_config: supabase.ok ? "configured" : "missing",
          database,
        },
      },
    },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
