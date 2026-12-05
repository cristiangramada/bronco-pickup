import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

/**
 * Browser tests run against a production build (`next build` + `next start`).
 * CI installs and runs Playwright's Chromium only; real Chrome and Edge are opt-in (see projects).
 * The server reads .env.local, so it talks to the local Supabase stack.
 */
export default defineConfig({
  testDir: "./e2e",
  // Auth tests need the local Supabase stack (npm run db:start); setup removes this run's accounts afterwards.
  globalSetup: "./e2e/support/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // NFR-09 acceptance runs: E2E_REAL_BROWSERS=1 adds the locally installed, stable
    // Google Chrome and Microsoft Edge. Run with --project=chrome --project=msedge. Off in CI.
    ...(process.env.E2E_REAL_BROWSERS
      ? [
          { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
          { name: "msedge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
        ]
      : []),
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
