// The event's workspace in Drive (2026-12-21): a folder per running event
// ("<semester>/<yyyy-MM-dd Title>" in its own shared drive,
// DRIVE_WORKSPACES_FOLDER_ID – not the photo drive) with two Google Docs the
// app writes – the description and the event's info (details, team,
// playbook, facts) – read-only in Drive, a shortcut "Photos" to the event's
// photo folder, and whatever material the team puts next to them. This file builds the Docs (HTML that Drive converts) and the
// folder path; lib/jobs/workspace.ts writes them.
import { formatCents, formatDateTime } from "@/lib/dates";
import { escapeHtml } from "@/lib/description/template";
import { photoFolderName, semesterFolderName } from "@/lib/photos";
import { hasFacts, leadLabel, prepDueDate, VERDICTS, type Debrief, type Playbook, type PlaybookFacts } from "@/lib/playbook";

export const DESCRIPTION_DOC = "Event description";
export const INFO_DOC = "Event info";
/** The shortcut to the event's photo folder (in the photo drive). */
export const PHOTOS_LINK = "Photos";
/** What the app puts into the folder: the Docs it writes (read-only) and the photo shortcut. */
export const APP_DOCS = [DESCRIPTION_DOC, INFO_DOC, PHOTOS_LINK];

/** ["2026 WiSe", "2026-12-21 Board Game Night"] below the workspace drive's root, named as the photo folders. */
export function workspacePath(dateIso: string, title: string): string[] {
  return [semesterFolderName(dateIso), photoFolderName(dateIso, title)];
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
const p = (text: string) => (text.trim() ? `<p>${e(text.trim()).replace(/\n/g, "<br>")}</p>` : "<p><i>–</i></p>");
const NOTE = (what: string) =>
  `<p style="color:#697080"><i>${what} is made by the MESA events app and read-only here. Change it in the app – it is exported again. Put your own material (routes, maps, sign-up sheets …) next to it in this folder.</i></p>`;

/** The description Doc: the post as it reads in Chat (the approved one when there is one). */
export function descriptionDoc(o: { title: string; html: string | null; status: string | null; appUrl: string }): string {
  return [
    `<h1>${e(o.title)}</h1>`,
    NOTE("This Doc"),
    `<p><b>Status:</b> ${e(o.status ?? "not started")} · <a href="${e(o.appUrl)}/description">Open in the app</a></p>`,
    "<hr>",
    o.html ?? "<p><i>No description written yet.</i></p>",
  ].join("\n");
}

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
  team: { name: string; role: "oc" | "helper" }[];
  helpersNeeded: number;
  playbook: Playbook | null;
  debrief: Debrief | null;
  facts: PlaybookFacts | null;
  appUrl: string;
  photosUrl: string | null;
}

/** The info Doc: everything the database knows that the next team can use. */
export function infoDoc(i: InfoInput): string {
  const row = (k: string, v: string | null | undefined) => (v ? `<tr><td><b>${e(k)}</b></td><td>${e(v)}</td></tr>` : "");
  const ocs = i.team.filter((t) => t.role === "oc").map((t) => t.name);
  const helpers = i.team.filter((t) => t.role === "helper").map((t) => t.name);
  const out: string[] = [
    `<h1>${e(i.title)}</h1>`,
    NOTE("This Doc"),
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
    `<p><b>OC:</b> ${e(ocs.join(", ") || "–")}<br><b>Helpers:</b> ${e(helpers.join(", ") || "–")} (${i.helpersNeeded} planned)</p>`,
  ];
  const pb = i.playbook;
  const d = i.debrief;
  if (pb || d) out.push("<h2>Playbook – for the next team</h2>");
  if (d) {
    if (d.verdict) out.push(`<p><b>Run it again?</b> ${e(VERDICTS.find((v) => v.value === d.verdict)!.label)}</p>`);
    out.push("<h3>Do this next time</h3>", p(d.recommendations), "<h3>What could be better</h3>", p(d.went_wrong), "<h3>What went well</h3>", p(d.went_well));
    if (d.helpers_recommended !== null) out.push(`<p><b>Helpers it takes:</b> ${d.helpers_recommended} plus the OC</p>`);
    if (d.contacts.trim()) out.push("<h3>Contacts &amp; bookings</h3>", p(d.contacts));
    if (d.money_note.trim()) out.push("<h3>Money</h3>", p(d.money_note));
  }
  if (pb) {
    out.push("<h3>Prep work</h3>");
    out.push(
      pb.prep.length
        ? `<table><tr><td><b>When</b></td><td><b>Date this time</b></td><td><b>Step</b></td><td><b>Done</b></td></tr>${pb.prep
            .map((s) => `<tr><td>${e(leadLabel(s.lead_days))}</td><td>${e(prepDueDate(i.startsAt, s.lead_days))}</td><td>${e(s.task)}</td><td>${s.done ? "✓" : ""}</td></tr>`)
            .join("")}</table>`
        : "<p><i>–</i></p>"
    );
    out.push("<h3>Materials</h3>");
    out.push(pb.materials.length ? `<ul>${pb.materials.map((m) => `<li>${m.qty ? `${e(m.qty)}× ` : ""}${e(m.name)}${m.note ? ` – ${e(m.note)}` : ""}</li>`).join("")}</ul>` : "<p><i>–</i></p>");
  }
  const f = i.facts;
  if (f && hasFacts(f) && Date.parse(i.startsAt) <= Date.now()) {
    out.push("<h2>This run in numbers</h2>", "<table>");
    out.push(
      row("Participants", f.headcount !== null ? `${f.headcount}${f.capacity ? ` of ${f.capacity}` : ""}` : f.signed_in ? `${f.signed_in} signed in` : null),
      row("Team", `${f.ocs} OC, ${f.helpers} helpers${f.dropped_out ? `, ${f.dropped_out} dropped out` : ""}`),
      row("Rating", f.rating !== null ? `${f.rating} / 5 (${f.feedback_count} responses)` : null),
      row("Spent", formatCents(f.spent_cents)),
      "</table>"
    );
    if (f.purchases.length) out.push("<h3>Bought</h3>", `<ul>${f.purchases.map((x) => `<li>${e(x.what || x.vendor)} – ${e(x.vendor)}, ${e(formatCents(x.cents))}</li>`).join("")}</ul>`);
    if (f.report) out.push(`<p><b>Goals reached:</b> ${f.report.goals_reached ? "yes" : "no"}</p>`);
  }
  out.push(`<p style="color:#697080"><i>Exported ${e(formatDateTime(new Date().toISOString()))}.</i></p>`);
  return out.join("\n");
}

/** The folder's top level as stored, the app's Docs first, then folders, then files. */
export function sortFiles(files: WorkspaceFile[]): WorkspaceFile[] {
  return [...files].sort((a, b) => Number(b.app) - Number(a.app) || Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name));
}

/** What the next run can copy: the team's own material, not the app's Docs. */
export const copyable = (files: readonly WorkspaceFile[]) => files.filter((f) => !f.app);
