// Build the final-project package: Python prepares the HTML and the source ZIP, Node prints the PDFs,
// Python checks everything and writes the README. Use this instead of `build.py all` when Python is the
// Microsoft Store version: it runs its child processes in a sandbox that can't see Playwright's browser.
//
// Usage, from the repository root:
//   node scripts/final-package/build.mjs [--out DIR] [--node-app DIR] [--secrets-from FILE]
// The options are passed to build.py (see its docstring).
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const nodeApp = opt("--node-app", path.join(here, "..", "..", "app"));
const python = process.env.PYTHON ?? "python";

function run(cmd, cmdArgs) {
  const r = spawnSync(cmd, cmdArgs, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  process.stdout.write(r.stdout ?? "");
  if (r.status !== 0) process.exit(r.status ?? 1);
  return r.stdout ?? "";
}

const prepared = run(python, [path.join(here, "build.py"), "prepare", ...args]);
const jobs = /PDF jobs: (.+)$/m.exec(prepared)?.[1]?.trim();
if (!jobs) {
  console.error("build.py prepare didn't report its jobs file");
  process.exit(1);
}
run(process.execPath, [path.join(here, "print-pdf.mjs"), nodeApp, jobs]);
run(python, [path.join(here, "build.py"), "finish", ...args]);
