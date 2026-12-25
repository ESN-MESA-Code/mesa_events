// Texts the platform posts to Google Chat (pure, unit-tested).
import { formatDateTime } from "@/lib/dates";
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
  return `👋 ${team.length ? `${team.map((p) => mention(p.email)).join(" ")} ` : ""}This is the space for *${e.title}*. The pinned message always shows who is on the team, what is next and the links.`;
}

export function rosterMessage(kind: "dropout" | "claim", person: string, role: "oc" | "helper", ocEmail: string | string[] | null, eventUrl: string, title: string): string {
  const roleName = role === "oc" ? "OC" : "helper";
  const tellOc = mentionOcs(ocEmail) ? ` ${mentionOcs(ocEmail)}` : "";
  if (kind === "dropout") {
    return `⚠️ ${person} dropped out as ${roleName} of *${title}*. The ${roleName} slot is open – anyone can claim it on the event page: ${eventUrl}${tellOc}`;
  }
  return `✅ ${person} took the open ${roleName} slot of *${title}*.${tellOc}`;
}

/** The published description as posted to the space: the text plus @all. */
export function publishedPost(chatText: string): string {
  return `${chatText}\n\n${MENTION_ALL}`;
}

/** The space (or, without one, each of OC and helpers) is told an event was cancelled or reopened. */
export function eventStatusMessage(kind: "cancelled" | "reopened", e: SpaceEvent, people: SpacePerson[], eventUrl: string, reason: string | null): string {
  const staff = people.filter((p) => p.kind !== "team").map((p) => mention(p.email));
  const tell = staff.length ? `\n${staff.join(" ")}` : "";
  if (kind === "cancelled") {
    return [
      `🚫 *${e.title}* on ${formatDateTime(e.starts_at)} is cancelled.${reason ? ` Reason: ${reason}` : ""}`,
      "Receipts you already registered stay valid – hand the paper receipts to Finance as usual.",
      `Event page: ${eventUrl}${tell}`,
    ].join("\n");
  }
  return [`✅ *${e.title}* on ${formatDateTime(e.starts_at)} is back on – the Events team reopened it.`, `Event page: ${eventUrl}${tell}`].join("\n");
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
      `🛑 ${who.events.map(mention).join(" ")} ${who.oc ?? "The OC"} asks to cancel *${e.title}* on ${formatDateTime(e.starts_at)}: “${text}”`,
      `It stays on until the Events team cancels it or keeps it on: ${eventUrl}`,
    ].join("\n");
  }
  return `✅ ${mentionOcs(who.ocEmail) ? `${mentionOcs(who.ocEmail)} ` : ""}The Events team keeps *${e.title}* on ${formatDateTime(e.starts_at)}: “${text}” – ${eventUrl}`;
}

/** At the event's start (the bot's photo reminder). */
export function photoStartMessage(title: string): string {
  return `${MENTION_ALL} 📸 *${title}* starts now – please take lots of pictures and videos for our socials! 🎉`;
}

/**
 * The next morning: where the pictures go, and – until it is in – the
 * event report for ESN Activities (the bot's upload reminder).
 */
export function photoUploadMessage(title: string, folder: { url: string; name: string }, reportUrl: string | null): string {
  const lines = [`${MENTION_ALL} 📤 Thanks for making *${title}* happen! Please upload your pictures and videos here: <${folder.url}|📁 ${folder.name}>`];
  if (reportUrl) lines.push(`One organizer please also fill in the short *event report* (for ESN Activities): ${reportUrl}`);
  return lines.join("\n");
}

/** The executive board uploaded the event to ESN Activities (the bot's "📢 PR has uploaded …"), once per event. */
export function esnUploadedMessage(title: string, url: string): string {
  return `${MENTION_ALL} 📢 The executive board has uploaded *${title}* on ESN Activities. <${url}|Open>`;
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
  sentBack = false
): string {
  const who = mentionOcs(ocEmail) ? `${mentionOcs(ocEmail)} ` : "";
  const due = deadline ? ` – due ${formatDateTime(deadline)}, after that it is late and the Events team decides whether the event still runs` : "";
  if (about === "description" && sentBack) {
    return `✍️ ${who}A reminder: Comms asked for changes to the description of *${title}* – please send it again${due}: ${eventUrl}/description`;
  }
  if (about === "description") {
    return `✍️ ${who}A reminder: please write the description of *${title}*${due}: ${eventUrl}/description`;
  }
  if (about === "report" || !missing.length) {
    return `📝 ${who}A reminder: please fill in the short event report of *${title}* (for ESN Activities): ${eventUrl}/hand-in#event-report`;
  }
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0];
  return `📝 ${who}A reminder: the hand-in of *${title}* is still missing ${list}: ${eventUrl}/hand-in`;
}

/** Comms published the event on a channel (the bot's "📢 PR has uploaded … on Telegram"), once per event and channel. */
export function channelPublishedMessage(title: string, channel: string, link: string | null): string {
  return `${MENTION_ALL} 📢 Comms has published *${title}* on ${channel}.${link ? ` <${link}|Open>` : ""}`;
}

/** Finance decided on the event's budget (round 2026-12-19). */
export function budgetReviewMessage(decision: "checked" | "approved" | "declined" | "discussing", title: string, ocEmail: string | string[] | null, remarks: string, url: string, reviewer: string): string {
  const who = mentionOcs(ocEmail) ? `${mentionOcs(ocEmail)} ` : "";
  const quote = remarks.trim() ? `\n> ${remarks.trim().replace(/\n+/g, "\n> ")}` : "";
  if (decision === "approved") return `💶 ${who}Finance approved the budget of *${title}*.${quote}\n${url}`;
  // Jobs queued before the one-step approval (round 2026-12-21) may still say "checked".
  if (decision === "checked") return `💶 ${who}Finance is looking at the budget of *${title}*.${quote}\n${url}`;
  if (decision === "declined") return `💶 ${who}Finance did not approve the budget of *${title}* yet – please change it and send it again:${quote}\n${url}`;
  return `💶 ${who}Finance has questions about the budget of *${title}* – let's talk here (${reviewer}):${quote}\n${url}`;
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
    return `🏫 New room request for *${r.title}*: ${r.when}, ${r.people} people, ${r.size} room${r.requirements ? ` – ${r.requirements}` : ""}.\n${url}`;
  }
  if (what === "booked") return `🏫 ${who}HR booked *${r.room}* for *${r.title}* (${r.when}).${r.note ? `\n> ${r.note}` : ""}\nThe location is updated.`;
  if (what === "declined") return `🏫 ${who}HR could not book a room for *${r.title}* (${r.when}):\n> ${r.note || "no reason given"}\n${url}`;
  return `🏫 The OC of *${r.title}* no longer needs the booked room *${r.room}* (${r.when}) – please cancel it with the university.\n${url}`;
}
