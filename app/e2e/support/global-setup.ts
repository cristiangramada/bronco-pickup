import { deleteRunData, runId, stack } from "./local-stack";

/** Fixes one run id for all workers and checks the local stack; returns teardown. */
export default function globalSetup() {
  const run = runId();
  try {
    stack();
  } catch (err) {
    throw new Error(`Local Supabase is required for the auth e2e tests (npm run db:start). ${(err as Error).message}`);
  }
  return async () => {
    if (process.env.KEEP_TEST_DATA === "1") return;
    await deleteRunData(run);
  };
}
