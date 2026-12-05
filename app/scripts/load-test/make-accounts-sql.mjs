// Writes a filled copy of create-accounts.template.sql for the NFR-02 load test (Stage 13).
//
//   node scripts/load-test/make-accounts-sql.mjs <output.sql> [count]
//
// Reads BP_LOAD_PASSWORD from the environment or app/.env.local (never committed), hashes it with
// bcrypt on the LOCAL Supabase database (pgcrypto; `npm run db:start` first), and puts only the hash
// in the output. Write the output outside the repository; it is for the SQL editor, then delete it.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const [output, countArg = "26"] = process.argv.slice(2);
if (!output) throw new Error("usage: node scripts/load-test/make-accounts-sql.mjs <output.sql> [count]");
const count = Number(countArg);
if (!Number.isInteger(count) || count < 1 || count > 99) throw new Error("count must be 1-99");

if (!process.env.BP_LOAD_PASSWORD && fs.existsSync(path.join(here, "../../.env.local"))) process.loadEnvFile(path.join(here, "../../.env.local"));
const password = process.env.BP_LOAD_PASSWORD;
if (!password || password.length < 12) throw new Error("Set BP_LOAD_PASSWORD (at least 12 characters) in app/.env.local");

const db = new pg.Client({ connectionString: process.env.BP_LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
await db.connect();
const { rows } = await db.query("select extensions.crypt($1, extensions.gen_salt('bf', 10)) as hash", [password]);
await db.end();
const hash = rows[0].hash;
if (!/^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/.test(hash)) throw new Error("unexpected hash format");

const sql = fs.readFileSync(path.join(here, "create-accounts.template.sql"), "utf8").replaceAll("__BCRYPT_HASH__", hash).replaceAll("__COUNT__", String(count));
fs.writeFileSync(output, sql);
console.log(`Wrote ${output} for ${count} accounts (bp-loadtest-01 … bp-loadtest-${String(count).padStart(2, "0")}@cpp.edu).`);
