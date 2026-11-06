import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

/**
 * Browser tests run against a production build (`next build` + `next start`).
 * Only Chromium is installed for Stage 1; Firefox/WebKit projects are added for later acceptance runs.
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
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
