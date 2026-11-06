import type { DatabaseHealth, HealthProbe } from "@/application/ports";
import type { DataClient } from "./client";

/** Database round-trip for /api/health/ready (public.health_check() returns true). */
export function createHealthProbe(db: DataClient, timeoutMs = 2000): HealthProbe {
  return {
    async checkDatabase(): Promise<DatabaseHealth> {
      try {
        const { data, error } = await db.rpc("health_check").abortSignal(AbortSignal.timeout(timeoutMs));
        return !error && data === true ? "ok" : "unreachable";
      } catch {
        return "unreachable";
      }
    },
  };
}
