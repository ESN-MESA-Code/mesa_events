#!/usr/bin/env node
// `npm run check:google` – checks the Google Workspace setup for production
// (service account, domain-wide delegation, the bot user, the shared drives,
// the alert webhook) from a laptop, with the app's own Google clients and
// nothing else: no app, no database. Staging always runs on the fakes, so this
// is the way to test real Google before the first production deploy.
//
//   npm run check:google -- --member you@esnmesa.org
//
// Without a key (workload identity federation, the production setup): it signs
// as GOOGLE_SERVICE_ACCOUNT_EMAIL through your own Google login – run
// `gcloud auth login` first; your account needs "Service Account Token
// Creator" on the service account. Only the first step differs from Vercel
// (there the project's OIDC token is exchanged instead); delegation, scopes,
// drives and groups are the same. With a JSON key instead: --key <file.json>.
//
// Settings: the production variable names (docs/DEPLOY.md) from the
// environment or from .env.google-check (git-ignored):
//   GOOGLE_CHAT_SUBJECT, GOOGLE_ADMIN_SUBJECT, GOOGLE_DRIVE_SUBJECT,
//   DRIVE_PHOTOS_FOLDER_ID, DRIVE_WORKSPACES_FOLDER_ID, BACKUP_DRIVE_FOLDER_ID,
//   GOOGLE_CHAT_CARDS, GOOGLE_CALENDAR_SYNC, GROUP_EVENTS … GROUP_ADMINS, ALERT_CHAT_WEBHOOK_URL (optional).
// A key, if used, is never printed.
//
// What it leaves behind: one Chat space "MESA Events check – delete me" (the
// app may not delete spaces; delete it in Chat), a direct message to --member,
// and a test message in the alert space. Its Drive folders go to the trash.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { values: args } = parseArgs({
  options: {
    key: { type: "string" },
    member: { type: "string" },
    env: { type: "string", default: ".env.google-check" },
    help: { type: "boolean", short: "h" },
  },
});
if (args.help) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 28).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(0);
}
const envFile = resolve(root, args.env);
if (existsSync(envFile)) process.loadEnvFile(envFile);
const env = process.env;

// The app's real clients (TypeScript, "@/…" imports).
const jiti = createJiti(import.meta.url, { alias: { "@": root } });
const { CHAT_SCOPES, GoogleChatClient } = await jiti.import(`${root}/lib/google/chat.ts`);
const { DRIVE_SCOPES, GoogleDriveClient } = await jiti.import(`${root}/lib/google/drive.ts`);
const { GROUP_MEMBER_SCOPE, GoogleDirectoryClient } = await jiti.import(`${root}/lib/google/directory.ts`);
const { CALENDAR_SCOPE, GoogleCalendarClient } = await jiti.import(`${root}/lib/google/calendar.ts`);
const { CALENDAR_DESCRIPTION, LABELS, calendarEntry, entryId } = await jiti.import(`${root}/lib/googleCalendar.ts`);
const { DriveBackupStore } = await jiti.import(`${root}/lib/backup/store.ts`);
const { accessToken, iamSigner } = await jiti.import(`${root}/lib/google/serviceAccount.ts`);
const { alertWebhook } = await jiti.import(`${root}/lib/alerts.ts`);

// --- reporting -------------------------------------------------------------

let failed = 0;
let skipped = 0;
const ok = (msg) => console.log(`  ✓ ${msg}`);
const skip = (msg) => {
  skipped++;
  console.log(`  – ${msg}`);
};
const bad = (msg, err) => {
  failed++;
  console.log(`  ✗ ${msg}`);
  if (err) {
    const text = String(err?.message ?? err);
    console.log(`      ${text.slice(0, 400).replace(/\n/g, "\n      ")}`);
    const tip = hint(text);
    if (tip) console.log(`      → ${tip}`);
  }
};
const section = (title) => console.log(`\n${title}`);

/** What the usual Google errors mean for this setup. */
function hint(text) {
  if (/unauthorized_client/.test(text))
    return "Domain-wide delegation is missing or lacks this scope: Admin console → Security → API controls → Domain-wide delegation, the service account's Unique ID with every scope of docs/DEPLOY.md, section 2a (it can take a few minutes).";
  if (/invalid_grant/.test(text) && /account not found/i.test(text))
    return "Google does not know this service account: it was deleted, or the key belongs to another one.";
  if (/invalid_grant/.test(text) && /email|user/i.test(text))
    return "The user it acts as does not exist or is suspended – check the address.";
  if (/invalid_grant/.test(text)) return "The key was deleted or the machine's clock is off.";
  if (/Signing as .* failed \(403\)|iam.serviceAccounts.signJwt/.test(text))
    return 'Grant "Service Account Token Creator" on the service account to the account that signs (your own for this check; the Vercel principal for production), and enable the IAM Service Account Credentials API.';
  if (/STS token exchange failed/.test(text))
    return "Workload identity federation: check the pool and provider IDs, the project number, the provider's issuer and allowed audience, and its attribute condition.";
  if (/SERVICE_DISABLED|has not been used in project|is disabled/.test(text))
    return "Enable this API in the Google Cloud project (APIs & Services → Library).";
  if (/Google Chat app not found|configure.*Chat app|Chat app/i.test(text))
    return "Fill in Google Chat API → Configuration (name, avatar, description) in the Cloud project.";
  if (/Not Authorized to access this resource|insufficient.*permission|Request had insufficient authentication scopes/i.test(text))
    return "The user it acts as lacks the admin privilege (custom role with Admin API → Groups → Read) or the scope.";
  if (/File not found|notFound|404/.test(text))
    return "Wrong folder ID, or the Drive user is not a member of that shared drive (add it as Content manager).";
  if (/insufficientFilePermissions|403/.test(text)) return "The Drive user can see the drive but not change it: make it Content manager.";
  return "";
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const CHECK_FOLDER = "_mesa-events-check";

// --- 1. the service account --------------------------------------------------

section("Service account");
let sa = null;
if (args.key) {
  const path = args.key.replace(/^~(?=\/)/, homedir());
  try {
    const json = JSON.parse(readFileSync(path, "utf8"));
    if (json.type !== "service_account" || !json.client_email || !json.private_key) throw new Error("not a service account JSON key");
    sa = { email: json.client_email, privateKey: json.private_key };
    ok(`key file read: ${json.client_email} (project ${json.project_id ?? "?"})`);
  } catch (e) {
    bad(`key file ${path}`, e);
  }
} else if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL) {
  bad("GOOGLE_SERVICE_ACCOUNT_EMAIL not set (or pass --key <file.json>)");
} else {
  let caller = null;
  try {
    caller = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    const who = execFileSync("gcloud", ["config", "get-value", "account"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    ok(`no key: signing through your gcloud login (${who || "?"})`);
  } catch (e) {
    bad("gcloud auth print-access-token failed – install the Google Cloud CLI and run `gcloud auth login`", e.stderr || e);
  }
  if (caller) sa = { email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, signJwt: iamSigner(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, async () => caller) };
}
if (!sa) finish();
try {
  await accessToken(sa, DRIVE_SCOPES);
  ok(`${sa.email}: token for the service account itself`);
} catch (e) {
  bad(sa.privateKey ? "the key is not accepted" : `signing as ${sa.email}`, e);
  finish();
}

// --- 2. reading the groups (role sync) ---------------------------------------

section(`Groups – role sync (acting as ${env.GOOGLE_ADMIN_SUBJECT || "the service account itself"})`);
const GROUPS = ["GROUP_EVENTS", "GROUP_COMMS", "GROUP_FINANCE", "GROUP_EXECUTIVES", "GROUP_BOARD", "GROUP_HR", "GROUP_NEWBIES", "GROUP_ADMINS"];
const set = GROUPS.filter((g) => env[g]);
if (!set.length) bad("no GROUP_* set (e.g. GROUP_EVENTS=events@esnmesa.org) – the role sync needs them");
else {
  try {
    await accessToken(sa, [GROUP_MEMBER_SCOPE], env.GOOGLE_ADMIN_SUBJECT || undefined);
    const directory = new GoogleDirectoryClient(sa, env.GOOGLE_ADMIN_SUBJECT || undefined);
    for (const g of set) {
      try {
        const n = (await directory.groupMemberEmails(env[g])).length;
        (n ? ok : bad)(`${g} = ${env[g]}: ${n} member${n === 1 ? "" : "s"}${n ? "" : " – empty or not readable"}`);
      } catch (e) {
        bad(`${g} = ${env[g]}`, e);
      }
    }
    for (const g of GROUPS.filter((g) => !env[g])) skip(`${g} not set`);
  } catch (e) {
    bad("token for reading groups", e);
  }
}

// --- 3. Google Chat (as the bot user) ----------------------------------------

section(`Google Chat (acting as ${env.GOOGLE_CHAT_SUBJECT || "?"})`);
if (!env.GOOGLE_CHAT_SUBJECT) bad("GOOGLE_CHAT_SUBJECT not set (the bot user, e.g. events-bot@esnmesa.org)");
else {
  const chat = new GoogleChatClient(sa, env.GOOGLE_CHAT_SUBJECT, fetch, { cards: env.GOOGLE_CHAT_CARDS !== "off" });
  try {
    await accessToken(sa, CHAT_SCOPES, env.GOOGLE_CHAT_SUBJECT);
    ok("token with the three Chat scopes");
    const space = await chat.createSpace({ displayName: "MESA Events check – delete me", requestId: `check-${stamp}` });
    ok(`space created: ${space.url}`);
    await chat.updateSpaceDetails(space.name, { description: "Test space of npm run check:google", guidelines: "Delete this space." });
    ok("description and guidelines set");
    if (args.member) {
      const isMember = async () => {
        const token = await accessToken(sa, CHAT_SCOPES, env.GOOGLE_CHAT_SUBJECT);
        const res = await fetch(`https://chat.googleapis.com/v1/${space.name}/members/${encodeURIComponent(args.member)}`, { headers: { Authorization: `Bearer ${token}` } });
        // Somebody taken out is still answered with 200, as NOT_A_MEMBER (seen 2026-12-28).
        return res.ok && (await res.json()).state === "JOINED";
      };
      await chat.addMember(space.name, args.member);
      if (!(await isMember())) throw new Error(`${args.member} was added but is not in the space`);
      // Taken out again, and really gone: someone who drops out must not go on reading the space (2026-12-26).
      await chat.removeMember(space.name, args.member);
      if (await isMember()) throw new Error(`${args.member} was removed but is still in the space`);
      await chat.addMember(space.name, args.member);
      ok(`${args.member} added, removed and added again`);
    } else skip("no --member: nobody added (pass --member you@esnmesa.org to test adding people)");
    const msg = await chat.postMessage(space.name, "Check message from npm run check:google.", `check-${stamp}`);
    await chat.updateMessage(msg.name, "Check message from npm run check:google – edited.");
    ok("message posted and edited");
    const status = await chat.postStatus(
      space.name,
      {
        text: "📌 *Status message check*\n→ this line stands alone\n→ and so does this one\n<https://events.esnmesa.org|A link>",
        fallback: "Status message check",
        card: { header: { title: "Status message check" }, sections: [{ widgets: [{ textParagraph: { text: "A card from the Chat app." } }] }] },
      },
      `check-status-${stamp}`
    );
    await chat.pinMessage(status.name);
    if (status.postedAs === "app") ok("status card posted by the Chat app and pinned");
    else if (env.GOOGLE_CHAT_CARDS === "off") ok("status posted as text (GOOGLE_CHAT_CARDS=off) and pinned");
    else bad("the status went out as text, not as a card: add the scope chat.memberships.app to the delegation and switch the Chat app on (docs/DEPLOY.md, section 2a, step 9)");
    await chat.postMessage(
      space.name,
      { text: `*Button check*\nA reply under the status${args.member ? `, for <users/${args.member}>` : ""}.`, buttons: [{ label: "Open MESA Events", url: "https://events.esnmesa.org" }] },
      `check-button-${stamp}`,
      { replyTo: status.name }
    );
    ok("message with a button posted in the status message's thread – look whether the button and the mention work");
    console.log("      Delete the space in Chat afterwards (⋮ → Delete) – the app is not allowed to delete spaces.");
  } catch (e) {
    bad("Chat", e);
  }
  if (args.member) {
    try {
      await chat.notify(args.member, "Check notification from npm run check:google.", `check-dm-${stamp}`);
      ok(`direct message to ${args.member} (notifications)`);
    } catch (e) {
      bad(`direct message to ${args.member}`, e);
    }
  }
}

// --- 3b. members' Google calendars -------------------------------------------

section("Google Calendar (acting as the member)");
if (env.GOOGLE_CALENDAR_SYNC !== "on") skip("GOOGLE_CALENDAR_SYNC is not on – members use the iCal link");
else if (!args.member) skip("no --member: pass --member you@esnmesa.org to test the calendar in your account");
else {
  const calendar = new GoogleCalendarClient(sa);
  let id = null;
  try {
    await accessToken(sa, [CALENDAR_SCOPE], args.member);
    ok("token with the calendar scope");
    id = await calendar.createCalendar(args.member, { summary: "MESA Events check", description: CALENDAR_DESCRIPTION, labels: Object.values(LABELS) });
    const uid = "event-00000000-0000-4000-8000-000000000001@mesa";
    const starts = new Date(Date.now() + 86_400_000).toISOString();
    const entry = calendarEntry({ uid, kind: "event", part: "oc", title: "Calendar check", starts_at: starts, ends_at: null, location: null, description: null, path: "/calendar", cancelled: false }, "https://events.esnmesa.org");
    await calendar.putEntry(args.member, id, entryId(uid), entry);
    await calendar.putEntry(args.member, id, entryId(uid), { ...entry, summary: "Calendar check – edited" });
    await calendar.deleteEntry(args.member, id, entryId(uid));
    // Written again after a deletion: an event that comes back must reappear.
    await calendar.putEntry(args.member, id, entryId(uid), entry);
    ok("calendar created; entry written, changed, removed and written again");
  } catch (e) {
    bad("Google Calendar", e);
  }
  if (id) {
    try {
      await calendar.deleteCalendar(args.member, id);
      ok("calendar deleted");
    } catch (e) {
      bad(`deleting the calendar "MESA Events check" – delete it by hand`, e);
    }
  }
}

// --- 4. Drive: photos and event workspaces -----------------------------------

const driveUser = env.GOOGLE_DRIVE_SUBJECT || undefined;
async function trash(id) {
  const token = await accessToken(sa, DRIVE_SCOPES, driveUser);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok) throw new Error(`Moving the check folder to the trash failed (${res.status}): ${await res.text()}`);
}

for (const [label, name] of [
  ["Drive – photos", "DRIVE_PHOTOS_FOLDER_ID"],
  ["Drive – event workspaces", "DRIVE_WORKSPACES_FOLDER_ID"],
]) {
  section(`${label} (acting as ${driveUser ?? "the service account itself"})`);
  if (!env[name]) {
    bad(`${name} not set`);
    continue;
  }
  const drive = new GoogleDriveClient(sa, env[name], driveUser);
  try {
    const folder = await drive.ensureFolder([CHECK_FOLDER]);
    ok(`folder created in ${name}`);
    // Reads only. Reserved ids, retries, moves and guests: `npm run proof:drive`, on test drives.
    if (!(await drive.readers(drive.root)).length) throw new Error("the drive does not say who may open it: the app would write nothing");
    ok("who may open the drive can be read");
    const mark = { eventId: crypto.randomUUID(), kind: "workspace" };
    const event = await drive.createFolder({ id: await drive.newFolderId(), name: "event", parentId: folder.id, stamp: mark });
    const docStamp = { ...mark, kind: "info" };
    const doc = await drive.createDoc(event.id, "check", "<p>Written by npm run check:google.</p>", docStamp);
    await drive.replaceDoc(doc.id, "<p>Written again.</p>", docStamp);
    await drive.createShortcut(event.id, "link", folder.id, { ...mark, kind: "photos_link" });
    const files = await drive.listFiles(event.id);
    if (files.length !== 2) throw new Error(`expected the test document and a shortcut in the folder, found ${files.length} file(s)`);
    ok("document written twice, shortcut made, both listed");
    await trash(folder.id);
    ok("check folder moved to the trash");
  } catch (e) {
    bad(label, e);
  }
}

// --- 5. Drive: backups --------------------------------------------------------

section(`Drive – backups (acting as ${driveUser ?? "the service account itself"})`);
if (!env.BACKUP_DRIVE_FOLDER_ID) bad("BACKUP_DRIVE_FOLDER_ID not set");
else {
  try {
    const store = new DriveBackupStore(sa, env.BACKUP_DRIVE_FOLDER_ID, driveUser);
    const { id: folder } = await store.folder([CHECK_FOLDER]);
    await store.put(folder, "check.json", JSON.stringify({ check: stamp }), "application/json");
    await store.put(folder, "check.csv", "a,b\n1,2\n", "text/csv", "sheet");
    ok("backup files written (a JSON file and a converted Sheet)");
    await store.remove(folder);
    ok("check folder removed");
  } catch (e) {
    bad("backups", e);
  }
}

// --- 6. Error alerts ----------------------------------------------------------

section("Error alerts (IT's Chat space)");
const hook = alertWebhook(env);
if (!env.ALERT_CHAT_WEBHOOK_URL) skip("ALERT_CHAT_WEBHOOK_URL not set (recommended)");
else if (!hook) bad("ALERT_CHAT_WEBHOOK_URL is not a https://chat.googleapis.com/… webhook");
else {
  try {
    const res = await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ text: "✅ Test alert from npm run check:google – the error alerts will arrive here." }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`webhook answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    ok("test alert posted");
  } catch (e) {
    bad("alert webhook", e);
  }
}

finish();

function finish() {
  console.log(
    failed
      ? `\n${failed} check(s) failed${skipped ? `, ${skipped} skipped` : ""}.`
      : `\nAll checks passed${skipped ? ` (${skipped} skipped)` : ""}.`
  );
  process.exit(failed ? 1 : 0);
}
