// `npm run backup:now -- <folder>` – writes a backup (lib/backup) into a
// folder on this computer right now: database.json, every table as CSV,
// the readable tables and the descriptions – the same as the nightly job
// writes to Google Drive. Against the local stack by default; with
// --remote, the Supabase project in the environment (needs
// SUPABASE_SERVICE_ROLE_KEY):
//   node --env-file=.env scripts/backup-now.mjs --remote ./backups
import "./staging/ts-loader.mjs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { LOCAL_ENV } from "./local-supabase.mjs";

const { runBackup } = await import("@/lib/backup/run");
const { LocalBackupStore } = await import("@/lib/backup/store");

const args = process.argv.slice(2);
const remote = args.includes("--remote");
const dir = args.find((a) => !a.startsWith("--"));
if (!dir) {
  console.error("Usage: npm run backup:now -- [--remote] <folder>");
  process.exit(1);
}
const env = remote ? process.env : { ...process.env, ...LOCAL_ENV };
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed.");
  process.exit(1);
}
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const result = await runBackup(admin, [new LocalBackupStore(resolve(dir))]);
console.log(`Backup ${result.date}: ${result.tables} tables, ${result.rows} rows, ${result.files} files → ${resolve(dir)}`);
for (const s of result.stores) if (!s.ok) console.error(`  ${s.kind} failed: ${s.error}`);
