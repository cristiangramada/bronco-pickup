// NFR-03 uptime check (Stage 14b): one scheduled 30-minute demonstration or test session.
//
//   BP_UPTIME_URL=https://broncopickup.me BP_UPTIME_OUT=<folder> node scripts/uptime/check.mjs
//
// Optional: BP_UPTIME_MINUTES (default 30), BP_UPTIME_LABEL (a note for the summary, e.g. "demo 1").
//
// What it does:
//  - Calls GET <url>/api/health/ready once a minute, on the minute from the start: a check at the
//    session start (minute 0), one each minute, and one at the end (minute 30), so 31 checks.
//  - A check succeeds only with HTTP 200 and {"data":{"status":"ready"}} within 10 seconds. That
//    endpoint also asks the database to answer (public.health_check()), so it covers the site and
//    the database together.
//  - Writes each check as it happens to uptime-<start>.jsonl in BP_UPTIME_OUT (so an interrupted run
//    still leaves its evidence), then summary-<start>.md. Prints each check too.
//  - Exits 0 only if every check succeeded (NFR-03: 100%). Ctrl+C ends early and counts as a fail.
//
// Uses no keys or passwords and needs no packages: it runs on Node 24 from any folder. Keep the
// computer awake and online for the whole session; a gap in the log is a missed check, not a success.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BASE = process.env.BP_UPTIME_URL?.replace(/\/$/, "");
const OUT = process.env.BP_UPTIME_OUT;
const MINUTES = Number(process.env.BP_UPTIME_MINUTES ?? 30);
const LABEL = process.env.BP_UPTIME_LABEL ?? "";
const TIMEOUT_MS = 10_000;

if (!BASE || !OUT) throw new Error("Set BP_UPTIME_URL (the site, e.g. https://broncopickup.me) and BP_UPTIME_OUT (a folder for the log).");
if (!Number.isInteger(MINUTES) || MINUTES < 1) throw new Error("BP_UPTIME_MINUTES must be a whole number of minutes, 1 or more.");

fs.mkdirSync(OUT, { recursive: true });
const started = new Date();
const stamp = started.toISOString().replace(/[:.]/g, "-");
const logFile = path.join(OUT, `uptime-${stamp}.jsonl`);
const summaryFile = path.join(OUT, `summary-${stamp}.md`);
const target = `${BASE}/api/health/ready`;
const checks = [];

async function check(n) {
  const at = new Date();
  const t0 = performance.now();
  const record = { n, at: at.toISOString(), ok: false, http: null, status: null, ms: null, vercelId: null, error: null };
  try {
    const res = await fetch(target, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    record.http = res.status;
    record.vercelId = res.headers.get("x-vercel-id");
    const body = await res.json().catch(() => null);
    record.status = body?.data?.status ?? null;
    record.ok = res.status === 200 && record.status === "ready";
  } catch (error) {
    record.error = error?.name === "TimeoutError" ? `no answer within ${TIMEOUT_MS / 1000} s` : String(error?.cause?.code ?? error?.message ?? error);
  }
  record.ms = Math.round(performance.now() - t0);
  checks.push(record);
  fs.appendFileSync(logFile, `${JSON.stringify(record)}\n`);
  console.log(`${record.at}  #${String(n).padStart(2, "0")}  ${record.ok ? "OK  " : "FAIL"}  ${record.http ?? "-"} ${record.status ?? record.error ?? ""}  ${record.ms} ms  ${record.vercelId ?? ""}`);
}

function writeSummary(stoppedEarly) {
  const ended = new Date();
  const expected = MINUTES + 1;
  const passed = checks.filter((c) => c.ok).length;
  const allPassed = !stoppedEarly && checks.length === expected && passed === expected;
  const regions = [...new Set(checks.map((c) => c.vercelId?.split("::").at(-2)).filter(Boolean))];
  const slowest = checks.reduce((m, c) => Math.max(m, c.ms ?? 0), 0);
  const lines = [
    `# Uptime check (NFR-03)${LABEL ? `: ${LABEL}` : ""}`,
    "",
    `- Target: \`${target}\`, once a minute for ${MINUTES} minute(s)`,
    `- Start: ${started.toISOString()} · End: ${ended.toISOString()}`,
    `- Checks: ${checks.length} of ${expected} expected; **${passed} succeeded** (${checks.length ? ((passed / checks.length) * 100).toFixed(1) : "0.0"}%)`,
    `- Slowest answer: ${slowest} ms · Function region(s) in \`x-vercel-id\`: ${regions.join(", ") || "none"}`,
    `- Result: **${allPassed ? "PASS" : "FAIL"}**${stoppedEarly ? " (stopped early)" : ""}`,
    "",
    "| # | Time (UTC) | Result | HTTP | Status | ms |",
    "|---|---|---|---|---|---|",
    ...checks.map((c) => `| ${c.n} | ${c.at} | ${c.ok ? "ok" : "**fail**"} | ${c.http ?? "-"} | ${c.status ?? c.error ?? "-"} | ${c.ms} |`),
    "",
  ];
  fs.writeFileSync(summaryFile, lines.join("\n"));
  console.log(`\n${passed}/${expected} checks succeeded → ${allPassed ? "PASS" : "FAIL"}\nLog: ${logFile}\nSummary: ${summaryFile}`);
  return allPassed;
}

process.on("SIGINT", () => {
  console.log("\nStopped early.");
  process.exit(writeSummary(true) ? 0 : 1);
});

console.log(`Checking ${target} once a minute for ${MINUTES} minute(s) (${MINUTES + 1} checks), starting ${started.toISOString()}.`);
for (let n = 0; n <= MINUTES; n++) {
  const due = started.getTime() + n * 60_000;
  const wait = due - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  await check(n);
}
process.exit(writeSummary(false) ? 0 : 1);
