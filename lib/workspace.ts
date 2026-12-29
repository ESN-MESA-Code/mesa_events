// The event's workspace in Drive (2026-12-21): a folder per running event
// ("<category>/<series>/<semester> - <yyyy-MM-dd Title>" since 2026-12-27, in its own shared drive,
// DRIVE_WORKSPACES_FOLDER_ID – not the photo drive) with two Google Docs the
// app writes – the published description and the event's info (details and
// team, nothing private) – written over at every export, a shortcut "Photos" to the event's
// photo folder, and whatever material the team puts next to them. This file builds the Docs (HTML that Drive converts) and the
// folder path; lib/jobs/workspace.ts writes them.
import { berlinDate, formatCents, formatDateTime } from "@/lib/dates";
import { escapeHtml } from "@/lib/description/template";
import { flatName, seriesTitle } from "@/lib/folderName";
import { formatKey, formatName, seriesNamed, type Format } from "@/lib/formats";
import { photoFolderName, semesterFolderName } from "@/lib/photos";

export const DESCRIPTION_DOC = "Event description";
export const INFO_DOC = "Event info";
/** The team's own Doc: the app makes it once and never touches it again. */
export const PLAN_DOC = "Event plan and handover";
/** A document of the team's that may be the plan: then the app asks, and makes none. */
export const looksLikePlan = (name: string) => /\bevent ?plan\b|\bhand-?over\b/i.test(name);
/** The shortcut to the event's photo folder (in the photo drive). */
export const PHOTOS_LINK = "Photos";

/** The top folders of the workspace drive, in the order the rules are read (drive_series_category_check is the same list). */
export const SERIES_CATEGORIES = ["Network Events", "Internal Events", "Weekend Trips", "Hikes", "Day Trips", "Local Events"] as const;
export type SeriesCategory = (typeof SERIES_CATEGORIES)[number];

export const SERIES_HINTS: Record<SeriesCategory, string> = {
  "Network Events": "ESN gatherings: National Assemblies, Regional Platforms",
  "Internal Events": "for MESA volunteers: team weekends, teambuilding",
  "Weekend Trips": "any trip with a night away, hikes too",
  Hikes: "one day, mainly for the hike",
  "Day Trips": "other trips there and back on one day, ski days too",
  "Local Events": "everything else: parties, dinners, sports, workshops, volunteering",
};

export interface Series {
  id: string;
  category: string;
  name: string;
}

/** "2026 WiSe - 2026-10-23 Berlin": an edition's folder, below its series. The first day counts. */
export const editionName = (dateIso: string, title: string, end?: string | null) => `${semesterFolderName(dateIso)} - ${photoFolderName(dateIso, title, end)}`;

/** Could a folder of this name, made by hand in the series, be the event's? The same day, or the same semester without a day. */
export function looksLikeEdition(name: string, dateIso: string): boolean {
  const day = /\d{4}-\d{2}-\d{2}/.exec(name)?.[0];
  return day ? day === dateIso : name.startsWith(semesterFolderName(dateIso));
}

export interface SeriesInput {
  title: string;
  type: string;
  audience: string;
  startsAt: string;
  endsAt: string | null;
  /** The name of the event's category in the app. */
  category: string | null;
}

/** The category that fits, first rule first. A suggestion: the team decides. */
export function suggestSeriesCategory(i: SeriesInput): SeriesCategory {
  if (/national assembl|nationalversammlung|regional platform|general assembly/i.test(i.title)) return "Network Events";
  if (i.audience === "members") return "Internal Events";
  // A party ends the next day too: a night away is longer.
  const overnight = !!i.endsAt && berlinDate(i.endsAt) > berlinDate(i.startsAt) && Date.parse(i.endsAt) - Date.parse(i.startsAt) >= 18 * 3_600_000;
  if (i.type === "weekend_trip" || overnight) return "Weekend Trips";
  if (/\bhik(e|es|ing)\b|wanderung/i.test(i.title) || (i.category?.startsWith("Hiking") && i.type === "day_trip")) return "Hikes";
  if (i.type === "day_trip" || i.category?.startsWith("Trips")) return "Day Trips";
  return "Local Events";
}

/** "Hike to the Herzogstand" → "Herzogstand", "Weekend in Berlin" → "Berlin": trips have one series per destination. Else the title. */
export const destinationOf = (title: string) =>
  title.replace(/^\s*(?:(?:day|weekend|city|hiking|ski)[ -]?trip|trip|weekend|hike|hiking|wanderung|ausflug|excursion)\s+(?:to|in|at|nach|auf|zum|zur)\s+(?:(?:the|den|die|das)\s+)?(?=\S)/i, "") || title;

/**
 * The existing series this event may be another run of, by the first of these names that fits one; in the likely
 * category if there are several. Null when that leaves a doubt.
 */
export function likelySeries<S extends Series>(names: readonly string[], category: string, series: readonly S[]): S | null {
  for (const key of names.map(formatKey)) {
    const hits = series.filter((s) => formatKey(s.name) === key);
    const near = hits.filter((s) => s.category === category);
    if (hits.length) return near.length === 1 ? near[0]! : hits.length === 1 ? hits[0]! : null;
  }
  return null;
}

/**
 * The series an event joins by its name alone, and the name of a new one otherwise (2026-12-29): "Day trip to Salzburg"
 * joins "Salzburg" – but a hike there, or a weekend, does not, and starts "Hike to Salzburg". A cause says so in its name.
 */
export const CAUSE = " (Social Impact)";
export function seriesFor<F extends Pick<Format, "id" | "name" | "active" | "merged_into" | "place">>(title: string, category: string, formats: readonly F[], cause = false): { series: F | null; name: string } {
  const both = (names: string[]) => names.flatMap((n) => [n, n + CAUSE]);
  const fresh = (name: string) => ({ series: null, name: cause ? name + CAUSE : name });
  const plain = (seriesTitle(formatName(destinationOf(title))) ?? "").slice(0, 80).trim() || flatName(title);
  const exact = seriesNamed(both([title, formatName(title)]), formats);
  if (exact) return { series: exact, name: exact.name };
  const short = seriesNamed(both([plain]), formats);
  if (!short) return fresh(plain);
  return (short.place?.category ?? category) === category ? { series: short, name: short.name } : fresh(flatName(formatName(title)).slice(0, 80).trim());
}

export interface WorkspaceFile {
  id: string;
  name: string;
  mime_type: string;
  url: string;
  folder: boolean;
  /** One of the Docs the app writes. */
  app: boolean;
  modified_at: string | null;
}

const e = escapeHtml;
const NOTE = (what: string) =>
  `<p style="color:#697080"><i><b>Please don't write in here:</b> ${what} is made by the MESA events app, and its next update replaces everything in it. Make changes in the app. Put your own material (routes, maps, sign-up sheets …) next to it in this folder.</i></p>`;

/** The description Doc: the post as it was published, for everybody. */
export function descriptionDoc(o: { title: string; html: string | null; appUrl: string }): string {
  return [
    `<h1>${e(o.title)}</h1>`,
    NOTE("this Doc"),
    `<p><a href="${e(o.appUrl)}/description">Open in the app</a></p>`,
    "<hr>",
    o.html ?? "<p><i>Not published yet.</i></p>",
  ].join("\n");
}

/**
 * Everything the info Doc may say (2026-12-27). Every member can open it in
 * Drive, so this list is short on purpose: what the calendar shows anyway,
 * and how many are on the team (names are behind the app's sign-in). Contacts, bookings, money, purchases, participants and
 * whatever the team wrote freely (debrief, prep steps, materials) stay in the
 * app – free text can hold any of them. The job reads only these columns.
 */
export interface InfoInput {
  title: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  meeting: string;
  category: string | null;
  format: string | null;
  capacity: number | null;
  priceCents: number | null;
  status: string;
  team: { oc: number; helpers: number };
  helpersNeeded: number;
  appUrl: string;
  photosUrl: string | null;
}

export function infoDoc(i: InfoInput): string {
  const row = (k: string, v: string | null | undefined) => (v ? `<tr><td><b>${e(k)}</b></td><td>${e(v)}</td></tr>` : "");
  return [
    `<h1>${e(i.title)}</h1>`,
    ...(i.status === "cancelled" ? ["<p><b>This event is cancelled.</b></p>"] : []),
    NOTE("this Doc"),
    `<p><a href="${e(i.appUrl)}">Open the event in the app</a>${i.photosUrl ? ` · <a href="${e(i.photosUrl)}">Photo folder</a>` : ""}</p>`,
    "<h2>The event</h2>",
    "<table>",
    row("When", `${formatDateTime(i.startsAt)}${i.endsAt ? ` – ${formatDateTime(i.endsAt)}` : ""}`),
    row("Where", i.location),
    row("Meeting point", i.meeting),
    row("Category", i.category),
    row("Format (recurring event)", i.format),
    row("Places", i.capacity !== null ? String(i.capacity) : null),
    row("Price", i.priceCents !== null ? (i.priceCents === 0 ? "Free" : formatCents(i.priceCents)) : null),
    row("Status", i.status),
    "</table>",
    "<h2>Team</h2>",
    `<p><b>OC:</b> ${i.team.oc || "–"}<br><b>Helpers:</b> ${i.team.helpers || "–"} (${i.helpersNeeded} planned)</p>`,
    `<p><a href="${e(i.appUrl)}">Who they are: in the app</a></p>`,
    "<h2>For the next team</h2>",
    `<p>Lessons, contacts, prep steps, materials and numbers are in the app: <a href="${e(i.appUrl)}/playbook">Playbook</a>.</p>`,
    `<p style="color:#697080"><i>Exported ${e(formatDateTime(new Date().toISOString()))}.</i></p>`,
  ].join("\n");
}

/** What the plan starts with. From then on it is the team's: never written, locked or replaced by the app. */
export function planDoc(o: { title: string }): string {
  return [
    `<h1>${e(o.title)}</h1>`,
    "<p>This Doc belongs to the event's team. The OC looks after it; everybody on the team writes in it. It works without the app, and the next team starts from it.</p>",
    "<p><i>Every member can open it: no phone numbers, participant lists, receipts or bank details in here.</i></p>",
    ...["What we want to do", "Who does what, until when", "How the day runs", "What we need", "If something goes wrong", "Handover: what the next team should know"].map((h) => `<h2>${h}</h2>\n<p></p>`),
  ].join("\n");
}

/** The folder's top level as stored, the app's Docs first, then folders, then files. */
export function sortFiles(files: WorkspaceFile[]): WorkspaceFile[] {
  return [...files].sort((a, b) => Number(b.app) - Number(a.app) || Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name));
}

/** What the next run can copy: the team's own material, not the app's Docs. */
export const copyable = (files: readonly WorkspaceFile[]) => files.filter((f) => !f.app);
