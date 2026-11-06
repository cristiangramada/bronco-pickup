import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Database integration tests (npm run test:db). Run against the LOCAL Supabase stack only
 * (`npm run db:start`); tests/db/global-setup.ts refuses any non-local target.
 * Files run one at a time so the concurrency tests are not disturbed by other suites.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // The pure adapter-mapping tests run here too, so coverage of src/data counts both halves.
    include: ["tests/db/**/*.test.ts", "src/data/auth-gateway.test.ts", "src/data/errors.test.ts", "src/data/profile-repository.test.ts"],
    globalSetup: ["./tests/db/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    coverage: {
      provider: "v8",
      include: ["src/data/**/*.ts"],
      exclude: ["src/data/database.types.ts", "src/**/*.test.ts"],
      reporter: ["text"],
    },
  },
});
