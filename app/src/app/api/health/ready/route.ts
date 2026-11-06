import { connection } from "next/server";
import { readPublicSupabaseConfig } from "@/config/env.public";

/**
 * Readiness: whether backing services are configured/reachable.
 * Stage 1 only checks configuration presence; a database round-trip is added in Stage 2.
 * Never echoes configuration values.
 */
export async function GET() {
  await connection();
  const supabase = readPublicSupabaseConfig();
  const ready = supabase.ok;
  return Response.json(
    {
      data: {
        status: ready ? "ready" : "not_ready",
        checks: {
          supabase_config: supabase.ok ? "configured" : "missing",
          database: "not_checked", // implemented in Stage 2
        },
      },
    },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
