#!/usr/bin/env node
// `npm run check:places -- --list <file>` – inside the release pause, right before scripts/drive-series.sql, and again
// before the jobs are resumed (docs/DEPLOY.md, "Places in the photo drive"): are the reviewed folders still where they
// were, and has nobody – the version before looks for folders by name – made a second one for a semester? Only reads.
//
// The list is private (chmod 600): { "drive", "categories": {}, "series": [], "photos_drive", "photos": {} }.
// Settings and sign-in as for `npm run proof:drive` (--env <file>, by default .env.google-check; `gcloud auth login`).
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { createJiti } from "jiti";
import { checkPlaces } from "./drive-places/check.mjs";
import { redact } from "./drive-proof/private.mjs";
import { readSettings } from "./drive-proof/settings.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
try {
  const { values: args } = parseArgs({ options: { list: { type: "string" }, env: { type: "string", default: ".env.google-check" } } });
  if (!args.list) throw new Error("Which list? --list <file>");
  const stat = lstatSync(args.list, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.mode & 0o077) throw new Error("The list must be a plain file that only you can read (chmod 600)");
  const list = JSON.parse(readFileSync(args.list, "utf8"));
  const envFile = resolve(root, args.env);
  const env = readSettings(process.env, existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {});

  const jiti = createJiti(import.meta.url, { alias: { "@": root } });
  const { GoogleDriveClient } = await jiti.import(`${root}/lib/google/drive.ts`);
  const { iamSigner } = await jiti.import(`${root}/lib/google/serviceAccount.ts`);
  const { semesterFolderName, semesterMeant } = await jiti.import(`${root}/lib/photos.ts`);
  const { wider } = await jiti.import(`${root}/lib/jobs/driveFolders.ts`);
  const { berlinDate } = await jiti.import(`${root}/lib/dates.ts`);
  const caller = async () => execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const sa = { email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, signJwt: iamSigner(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, caller) };
  const at = (folder) => new GoogleDriveClient(sa, folder, env.GOOGLE_DRIVE_SUBJECT);
  const { wrong, notes } = await checkPlaces(list, { workspaces: at(env.DRIVE_WORKSPACES_FOLDER_ID), photos: at(env.DRIVE_PHOTOS_FOLDER_ID), semesterMeant, wider, current: semesterFolderName(berlinDate(new Date().toISOString())) });
  for (const n of notes) console.log(`· ${n} – the app makes no album there until it is`);
  for (const w of wrong) console.log(`✗ ${w}`);
  console.log(wrong.length ? "STOP: do not resume the jobs. Nothing goes to the bin before somebody has compared the folders." : `✓ ${Object.keys(list.categories).length} categories, ${list.series.length} series and ${Object.keys(list.photos).length} photo places are where they should be, one folder each`);
  process.exitCode = wrong.length ? 1 : 0;
} catch (e) {
  console.error(redact(e.message));
  process.exitCode = 1;
}
