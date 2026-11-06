import { connection } from "next/server";

/**
 * Liveness: the Next.js server is running. Reveals no configuration or secrets.
 * Database readiness is reported separately at /api/health/ready.
 */
export async function GET() {
  await connection(); // evaluate per request, never prerendered
  return Response.json(
    { data: { status: "ok", service: "bronco-pickup", time: new Date().toISOString() } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
