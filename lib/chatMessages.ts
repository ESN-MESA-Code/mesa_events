// Texts the platform posts to Google Chat (pure, unit-tested).
// Links carry words, typed text goes through lib/chatMarkup.ts (2026-12-26).
import { formatDateTime } from "@/lib/dates";
import { bold, link, plain, quote } from "@/lib/chatMarkup";
import { MENTION_ALL, SPACE_DESCRIPTION_MAX, mention } from "@/lib/google/types";
import { truncate } from "@/lib/google/chat";

export interface SpacePerson {
  email: string;
  name: string;
  kind: "oc" | "helper" | "team";
}

export interface SpaceEvent {
  id: string;
  title: string;
  starts_at: string;
}

export function spaceDisplayName(e: SpaceEvent): string {
  return truncate(`${e.title} · ${formatDateTime(e.starts_at)}`, 128);
}

/** The space description: date, OCs and helpers (plain text; helpers since 2026-12-25). */
export function spaceDescription(e: SpaceEvent, people: SpacePerson[]): string {
  const names = (kind: SpacePerson["kind"]) => people.filter((p) => p.kind === kind).map((p) => p.name).join(", ");
  return truncate(`📅 ${formatDateTime(e.starts_at)} · OC: ${names("oc") || "open"} · Helpers: ${names("helper") || "none yet"}`, SPACE_DESCRIPTION_MAX);
}

/** One or several OCs (round 2026-11-04: an event can have several) as @-mentions, or "". */
function mentionOcs(ocEmail: string | string[] | null): string {
  return [ocEmail ?? []].flat().map(mention).join(" ");
}

export function spaceGuidelines(e: SpaceEvent, people: SpacePerson[], eventUrl: string): string {
  const oc = people.filter((p) => p.kind === "oc");
  const helpers = people.filter((p) => p.kind === "helper");
  return [
    `${e.title} – ${formatDateTime(e.starts_at)}`,
    `OC: ${oc.map((p) => p.name).join(", ") || "open"}`,
    `Helpers: ${helpers.map((p) => p.name).join(", ") || "none yet"}`,
    `Event page (details, description, attendance, receipts): ${eventUrl}`,
  ].join("\n");
}

/**
 * Says hello to the team once, @-mentioning OC and helpers so they notice the
 * new space. Who does what, the stage and the links are in the pinned status
 * message above it (lib/chatStatus.ts, 2026-12-25).
 */
export function welcomeMessage(e: SpaceEvent, people: SpacePerson[]): string {
  const team = [...people.filter((p) => p.kind === "oc"), ...people.filter((p) => p.kind === "helper")];
  return `👋 ${team.length ? `${team.map((p) => mention(p.email)).join(" ")} ` : ""}This is the space for ${bold(e.title)}. The pinned message always shows who is on the team, what is next and the links.`;
}

/** Someone left or took a slot. `ocEmail`: mentioned in the space; null in a direct message to the OC, who knows it is for them. */
export function rosterMessage(kind: "dropout" | "claim", person: string, role: "oc" | "helper", ocEmail: string | string[] | null, eventUrl: string, title: string): string {
  const roleName = role === "oc" ? "OC" : "helper";
  const tellOc = mentionOcs(ocEmail) ? ` ${mentionOcs(ocEmail)}` : "";
  if (kind === "dropout") {
    return `⚠️ ${plain(person)} dropped out as ${roleName} of ${bold(title)}. The ${roleName} slot is open – anyone can claim it on the ${link(eventUrl, "event page")}.${tellOc}`;
  }
  return `✅ ${plain(person)} took the open ${roleName} slot of ${bold(title)}. ${link(eventUrl, "Open event")}${tellOc}`;
}

/** The published description as posted to the space: the text plus @all. */
export function publishedPost(chatText: string): string {
  return `${chatText}\n\n${MENTION_ALL}`;
}

/** The space (or, without one, each of OC and helpers) is told an event was cancelled or reopened. */
export function eventStatusMessage(kind: "cancelled" | "reopened", e: SpaceEvent, people: SpacePerson[], eventUrl: string, reason: string | null): string {
  const staff = people.filter((p) => p.kind !== "team").map((p) => mention(p.email));
  const tell = staff.length ? `\n${staff.join(" ")}` : "";
  const page = link(eventUrl, "Open event");
  if (kind === "cancelled") {
    return [
      `🚫 ${bold(e.title)} on ${formatDateTime(e.starts_at)} is cancelled.${reason ? ` Reason: ${quote(reason)}` : ""}`,
      `Receipts you already registered stay valid – hand the paper receipts to Finance as usual. ${page}${tell}`,
    ].join("\n");
  }
  return `✅ ${bold(e.title)} on ${formatDateTime(e.starts_at)} is back on – the Events team reopened it. ${page}${tell}`;
}

/** What a team made its plans with: the start, the place, the meeting point ("" = none). */
export interface EventFacts {
  startsAt: string;
  place: string;
  meeting: string;
}

/**
 * The event moved, or its place changed after the description was out
 * (2026-12-26): the pinned message is only edited, which nobody is notified
 * of. Null when nothing differs (moved and moved back). `fixPost`: the
 * description still says the old date – its OC is asked to change it.
 */
export function eventChangedMessage(title: string, was: EventFacts, now: EventFacts, people: SpacePerson[], eventUrl: string, fixPost: boolean): string | null {
  const lines: string[] = [];
  if (Date.parse(was.startsAt) !== Date.parse(now.startsAt)) lines.push(`🗓️ Now *${formatDateTime(now.startsAt)}* (was ${formatDateTime(was.startsAt)})`);
  if (was.place !== now.place) lines.push(`📍 ${now.place ? `Now ${bold(now.place)}` : "The place is open again"}${was.place ? ` (was ${plain(was.place)})` : ""}`);
  if (was.meeting !== now.meeting) lines.push(`🤝 ${now.meeting ? bold(now.meeting) : "No separate meeting point any more – meet at the event's place"}${was.meeting ? ` (was: ${plain(was.meeting)})` : ""}`);
  if (!lines.length) return null;
  const staff = people.filter((p) => p.kind !== "team").map((p) => mention(p.email));
  const ocs = people.filter((p) => p.kind === "oc").map((p) => mention(p.email));
  if (fixPost) lines.push(`✍️ ${ocs.length ? `${ocs.join(" ")} please` : "Please"} change the date in the ${link(`${eventUrl}/description`, "description")} too.`);
  return [`⏰ ${bold(title)} has changed:`, ...lines, `Can't make it any more? Drop out on the ${link(eventUrl, "event page")}.${staff.length ? ` ${staff.join(" ")}` : ""}`].join("\n");
}

/**
 * The OC asks the Events team to cancel (round 2026-11-03): the Events team
 * mentioned, the reason, and that the event runs until they decide; or the
 * Events team keeps it on and tells the OC why.
 */
export function cancellationMessage(
  kind: "requested" | "declined",
  e: SpaceEvent,
  who: { oc: string | null; ocEmail: string | string[] | null; events: string[] },
  text: string,
  eventUrl: string
): string {
  if (kind === "requested") {
    return [
      `🛑 ${who.events.map(mention).join(" ")} ${plain(who.oc ?? "The OC")} asks to cancel ${bold(e.title)} on ${formatDateTime(e.starts_at)}: ${quote(text)}`,
      `It stays on until the Events team cancels it or keeps it on: ${link(eventUrl, "Decide on the event page")}`,
    ].join("\n");
  }
  return `✅ ${mentionOcs(who.ocEmail) ? `${mentionOcs(who.ocEmail)} ` : ""}The Events team keeps ${bold(e.title)} on ${formatDateTime(e.starts_at)}: ${quote(text)} ${link(eventUrl, "Open event")}`;
}

/** At the event's start (the bot's photo reminder). */
export function photoStartMessage(title: string): string {
  return `${MENTION_ALL} 📸 ${bold(title)} starts now – please take lots of pictures and videos for our socials! 🎉`;
}

/**
 * The next morning: where the pictures go, and – until it is in – the
 * event report for ESN Activities (the bot's upload reminder).
 */
export function photoUploadMessage(title: string, folder: { url: string; name: string }, reportUrl: string | null): string {
  const lines = [`${MENTION_ALL} 📤 Thanks for making ${bold(title)} happen! Please upload your pictures and videos here: ${link(folder.url, `📁 ${folder.name}`)}`];
  if (reportUrl) lines.push(`And one of you, please fill in the short ${link(reportUrl, "event report")} (for ESN Activities).`);
  return lines.join("\n");
}

/** The executive board uploaded the event to ESN Activities (the bot's "📢 PR has uploaded …"), once per event. */
export function esnUploadedMessage(title: string, url: string): string {
  return `${MENTION_ALL} 📢 The executive board has uploaded ${bold(title)} on ESN Activities. ${link(url, "Open")}`;
}

/**
 * The automatic reminder to the OC (round 2026-11-03): the description, or
 * what is missing from the hand-in after the event (`missing`, e.g.
 * ["the attendance list", "the event report"]). "report" is the old manual
 * reminder of the event report, still in the queue. A description Comms
 * sent back (`sentBack`) is asked for again, with its own due date.
 */
export function remindOcMessage(
  about: "description" | "handin" | "report",
  title: string,
  ocEmail: string | string[] | null,
  eventUrl: string,
  deadline: string | null,
  missing: string[] = [],
  sentBack = false,
  now = Date.now()
): string {
  const who = mentionOcs(ocEmail) ? `${mentionOcs(ocEmail)} ` : "";
  // Reminders go on after the deadline: then it is late already (2026-12-26).
  const late = !!deadline && Date.parse(deadline) < now;
  const due = !deadline
    ? "."
    : late
      ? ` – it was due ${formatDateTime(deadline)}. It is late now, and the Events team decides whether the event still runs.`
      : ` – due ${formatDateTime(deadline)}, after that it is late and the Events team decides whether the event still runs.`;
  if (about === "description" && sentBack) {
    return `✍️ ${who}A reminder: Comms asked for changes to the description of ${bold(title)} – please send it again${due} ${link(`${eventUrl}/description`, "Open the description")}`;
  }
  if (about === "description") {
    return `✍️ ${who}A reminder: please write the description of ${bold(title)}${due} ${link(`${eventUrl}/description`, "Open the description")}`;
  }
  if (about === "report" || !missing.length) {
    return `📝 ${who}A reminder: please fill in the short event report of ${bold(title)} (for ESN Activities). ${link(`${eventUrl}/hand-in#event-report`, "Open the report")}`;
  }
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0];
  return `📝 ${who}A reminder: the hand-in of ${bold(title)} is still missing ${list}. ${link(`${eventUrl}/hand-in`, "Open the hand-in")}`;
}

/** Comms published the event on a channel (the bot's "📢 PR has uploaded … on Telegram"), once per event and channel. */
export function channelPublishedMessage(title: string, channel: string, url: string | null): string {
  return `${MENTION_ALL} 📢 Comms has published ${bold(title)} on ${channel}.${url ? ` ${link(url, "Open")}` : ""}`;
}

/**
 * Finance decided on the event's budget (round 2026-12-19). `reviewer`: their
 * address, mentioned when they want to talk. `inSpace`: false in a direct
 * message (no space yet), where Finance does not read along.
 */
export function budgetReviewMessage(decision: "checked" | "approved" | "declined" | "discussing", title: string, ocEmail: string | string[] | null, remarks: string, url: string, reviewer: string | null, inSpace = true): string {
  const who = mentionOcs(ocEmail) ? `${mentionOcs(ocEmail)} ` : "";
  const said = remarks.trim() ? ` ${quote(remarks)}` : "";
  const open = link(url, "Open the budget");
  if (decision === "approved") return `💶 ${who}Finance approved the budget of ${bold(title)}.${said} ${open}`;
  // Jobs queued before the one-step approval (round 2026-12-21) may still say "checked".
  if (decision === "checked") return `💶 ${who}Finance is looking at the budget of ${bold(title)}.${said} ${open}`;
  if (decision === "declined") return `💶 ${who}Finance did not approve the budget of ${bold(title)} yet – please change it and send it again:${said} ${open}`;
  return `💶 ${who}Finance has questions about the budget of ${bold(title)} – ${inSpace ? `let's talk here${reviewer ? ` with ${mention(reviewer)}` : ""}` : reviewer ? `please write to ${mention(reviewer)}` : "please write to Finance"}:${said} ${open}`;
}

/** A room request changed (round 2026-12-19): to HR when asked, to the event when HR answered. */
export function roomRequestMessage(
  what: "requested" | "booked" | "declined" | "cancelled",
  r: { title: string; when: string; people: number; size: string; requirements: string; room: string; note: string },
  ocEmail: string | string[] | null,
  url: string
): string {
  const who = mentionOcs(ocEmail) ? `${mentionOcs(ocEmail)} ` : "";
  if (what === "requested") {
    return `🏫 New room request for ${bold(r.title)}: ${r.when}, ${r.people} people, ${r.size} room${r.requirements ? ` – ${quote(r.requirements)}` : ""}. ${link(url, "Open room bookings")}`;
  }
  if (what === "booked") return `🏫 ${who}HR booked ${bold(r.room)} for ${bold(r.title)} (${r.when}).${r.note ? ` ${quote(r.note)}` : ""} The location is updated. ${link(url, "Open event")}`;
  if (what === "declined") return `🏫 ${who}HR could not book a room for ${bold(r.title)} (${r.when}): ${r.note ? quote(r.note) : "no reason given."} ${link(url, "Open event")}`;
  return `🏫 The OC of ${bold(r.title)} no longer needs the booked room ${bold(r.room)} (${r.when}) – please cancel it with the university. ${link(url, "Open room bookings")}`;
}
