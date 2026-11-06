// Writes app/.env.local for the LOCAL Supabase stack (`npm run env:local`), from `supabase status`.
// Used by CI before the browser tests, and handy after `npm run db:start` on a new machine.
// Refuses non-local targets, never overwrites an existing file (pass --force to replace it) and
// prints no key values.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const target = fileURLToPath(new URL("../.env.local", import.meta.url));
if (existsSync(target) && !process.argv.includes("--force")) {
  console.log(".env.local already exists; leaving it unchanged (use --force to replace it).");
  process.exit(0);
}

let status;
try {
  const raw = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  status = JSON.parse(raw.slice(raw.indexOf("{")));
} catch {
  console.error("Local Supabase is not running. Start it with `npm run db:start` first.");
  process.exit(1);
}

const host = new URL(status.API_URL).hostname;
if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(host)) {
  console.error("Refusing to write .env.local for a non-local Supabase target.");
  process.exit(1);
}
if (!status.PUBLISHABLE_KEY || !status.SECRET_KEY) {
  console.error("`supabase status` did not report PUBLISHABLE_KEY and SECRET_KEY.");
  process.exit(1);
}

writeFileSync(
  target,
  [
    "# Local development only (gitignored). Written by `npm run env:local` from `supabase status`.",
    `NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
    `SUPABASE_SECRET_KEY=${status.SECRET_KEY}`,
    "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
    `LOCAL_SEED_PASSWORD=${randomBytes(18).toString("base64url")}`,
    "",
  ].join("\n"),
  { mode: 0o600 },
);
console.log("Wrote .env.local for the local Supabase stack.");
