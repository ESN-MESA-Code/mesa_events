#!/usr/bin/env node
// `npm run proof:drive` – proves on real Google what its documentation leaves
// open and the event folders depend on: ids reserved for folders in a shared
// drive, reading who may open a folder, moving folders with their contents,
// links from one drive to another – with the bot's real role and scopes
// (docs/DEPLOY.md, "Proof on real Drive").
//
// Needs two EMPTY TEST DRIVES, one for photos and one for workspaces, with the
// bot user in the same role as in the real ones, Docker, and
//
// * a private input file, readable only by you (chmod 600), by default
//   ~/.config/mesa-drive-proof/input.json:
//     { "guest": "<an outside address you own>",
//       "photos": { "id": "<drive id>", "name": "<its name>" },
//       "workspaces": { "id": "<drive id>", "name": "<its name>" },
//       "members": { "<address>": "organizer", "<bot user>": "fileOrganizer" },
//       "production": { "photos": "<drive id>", "workspaces": "<drive id>", "backups": "<drive id>" },
//       "retired": ["<drive id>"] }
//   "production" are the app's real drives today, looked up independently of
//   the settings; "retired" those of before ([] for none): never touched.
//   The run stops unless both test drives have exactly these names and members and
//   nothing in them, their bins included. Nothing of it is printed;
// * GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_DRIVE_SUBJECT, DRIVE_PHOTOS_FOLDER_ID,
//   DRIVE_WORKSPACES_FOLDER_ID, BACKUP_DRIVE_FOLDER_ID – from the environment
//   or .env.google-check in this checkout (--env <file> for another place).
//   Where both say something, they must say the same. The last three name the
//   REAL folders: only to refuse their drives, by asking which drive each is in.
//   If that is not the one under "production", the run stops. Sign-in: `gcloud auth login`, as in check:google.
//
//   npm run proof:drive -- --check-settings     (first: only compares these
//                      drives; says match, mismatch or unresolved for each)
//   npm run proof:drive [-- --input <file>]
//
// The guest gets read access, without an e-mail, to folders with nothing in
// them, one at a time; while that lasts, the run can write no document. The
// access is noted before it is given (~/.local/state/mesa-drive-proof), taken
// away and looked for again before anything goes to the test drives' bins. The
// run fails if any of that cannot be confirmed. If it was cut off:
//
//   npm run proof:drive -- --clean-up <the journal it named>
//
// with the same input file. That changes nothing unless every line of the
// journal fits these two drives and that run: each folder is looked up first,
// by its drive, its place and the run's stamp. Only the guest's own access is
// ever taken away, and only the guest that run had. If anybody or anything else
// turns up in the test drives, the test work ends, the guest is taken out, and
// all the rest stays as it is for somebody to look at.
//
// The app's jobs run with a database made for this run, and removed with it.
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { createJiti } from "jiti";
import { proofGoogle } from "./drive-proof/google.mjs";
import { readInput, redact } from "./drive-proof/private.mjs";
import { runProof } from "./drive-proof/run.mjs";
import { allMatch, compareDrives, readSettings } from "./drive-proof/settings.mjs";
import { LOCAL_ENV } from "./local-supabase.mjs";
import { throwawayDatabase } from "./throwaway-db.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stop = (why) => {
  console.error(redact(why));
  process.exit(1);
};
let args;
try {
  ({ values: args } = parseArgs({ options: { input: { type: "string", default: join(homedir(), ".config/mesa-drive-proof/input.json") }, env: { type: "string", default: ".env.google-check" }, "clean-up": { type: "string" }, "check-settings": { type: "boolean", default: false } } }));
} catch {
  stop("Only --input, --env, --check-settings and --clean-up (see the top of scripts/drive-proof.mjs). Addresses belong in the input file, never here.");
}

let input;
try {
  input = readInput(args.input);
} catch (e) {
  stop(e.message);
}
// Only these names; whatever else is in the file is not taken over.
const envFile = resolve(root, args.env);
const fromFile = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
let env;
try {
  env = readSettings(process.env, fromFile);
} catch (e) {
  stop(e.message);
}

let journal;
if (args["clean-up"] && args["check-settings"]) stop("Either --check-settings or --clean-up.");
if (args["clean-up"]) {
  try {
    journal = readFileSync(args["clean-up"], "utf8");
  } catch {
    stop("The journal cannot be read");
  }
}
const state = join(homedir(), ".local/state/mesa-drive-proof");
if (!args["check-settings"]) mkdirSync(state, { recursive: true, mode: 0o700 });
const journalFile = args["clean-up"] ?? join(state, `${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
/** On the disk before the request goes out: ids only (drive-proof/journal.mjs). */
const note = (kind, id, more = {}) => {
  const fd = openSync(journalFile, "a", 0o600);
  writeSync(fd, `${JSON.stringify({ at: new Date().toISOString(), kind, id, ...more })}\n`);
  fsyncSync(fd);
  closeSync(fd);
};

let stopping = false;
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.on(s, () => {
    stopping = true;
    console.log("\nStopping after this step, then cleaning up – please wait.");
  });

let passed = false;
try {
  const jiti = createJiti(import.meta.url, { alias: { "@": root } });
  const { DRIVE_SCOPES, GoogleDriveClient } = await jiti.import(`${root}/lib/google/drive.ts`);
  const { accessToken, iamSigner } = await jiti.import(`${root}/lib/google/serviceAccount.ts`);
  const { wider } = await jiti.import(`${root}/lib/jobs/driveFolders.ts`);
  const { googleClients } = await jiti.import(`${root}/lib/google/index.ts`);
  const { HANDLERS } = await jiti.import(`${root}/lib/jobs/handlers.ts`);

  const caller = () => {
    try {
      return execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      throw new Error("No sign-in: run `gcloud auth login`");
    }
  };
  const sa = { email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, signJwt: iamSigner(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, async () => caller()) };
  const drive = proofGoogle(() => accessToken(sa, DRIVE_SCOPES, env.GOOGLE_DRIVE_SUBJECT));
  // Without all three it could not tell a real drive from a test one.
  const { result, drives: realDrives } = await compareDrives({ env, input, driveOf: drive.driveOf });
  if (args["check-settings"] || !allMatch(result)) for (const [role, is] of Object.entries(result)) console.log(`${role}: ${is}`);
  if (args["check-settings"]) process.exit(allMatch(result) ? 0 : 1);
  if (!allMatch(result)) throw new Error("The settings do not mean the drives written down as production. Nothing was done.");
  let lose = false;
  const lossy = async (url, init) => {
    const res = await fetch(url, init);
    if (!lose || init?.method !== "POST" || !String(url).startsWith("https://www.googleapis.com/drive/v3/files?")) return res;
    lose = false;
    await res.arrayBuffer();
    throw new Error("the answer got lost (on purpose)");
  };
  console.log(`Journal: ${journalFile}`);
  passed = await runProof({
    input,
    realDrives,
    drive,
    clientFor: (folder) => new GoogleDriveClient(sa, folder, env.GOOGLE_DRIVE_SUBJECT, lossy),
    wider,
    loseNextAnswer: () => void (lose = true),
    note,
    journal,
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    say: (text) => console.log(text),
    stopped: () => stopping,
    database: async () => {
      console.log("A database for this run is being made …");
      const db = throwawayDatabase({ name: "proof", ports: "27", api: true });
      try {
        db.start();
      } catch (e) {
        db.remove();
        throw e;
      }
      const admin = createClient(db.url, LOCAL_ENV.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const fakes = googleClients(admin, { GOOGLE_MODE: "fake" });
      return {
        admin,
        run: (kind, event_id, more = {}, { ws, photos }) => HANDLERS[kind]({ payload: { event_id, ...more } }, { admin, google: { ...fakes, mode: "real", drive: photos, workspaces: ws }, env: {}, baseUrl: "http://localhost:3000" }),
        remove: async () => db.remove(),
      };
    },
  });
} catch (e) {
  console.log(redact(`  ✗ ${String(e?.message ?? e).slice(0, 600)}`));
}
if (args["clean-up"]) console.log(passed ? "\nCleaned up." : "\nNOT cleaned up.");
else console.log(passed ? "\nPassed." : `\nNOT passed – do not release the event folders before this does. If something is left: npm run proof:drive -- --clean-up ${journalFile}`);
process.exit(passed ? 0 : 1);
