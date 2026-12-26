// The one status message of an event's Chat space (2026-12-25): what, when,
// where, who, the stage and what is open next, with links to the event's
// pages. Kept up to date by editing it (lib/jobs/chatStatus.ts) instead of
// posting news. As text (Chat's own markup) and as a card with the same
// content. Pure (tests/unit/chatStatus.test.ts).
import { eventChecklist, nextStep, type ChecklistInput } from "@/lib/checklist";
import { eventOver } from "@/lib/attendance/window";
import { berlinDate, eventDays, eventTimeRange, formatDate, formatDateTime } from "@/lib/dates";
import { bold, link, plain } from "@/lib/chatMarkup";
import type { StatusContent } from "@/lib/google/types";

export const STAGES = ["Planning", "Roster confirmed", "Description published", "Event day", "Hand-in", "Done"] as const;
export type EventStage = (typeof STAGES)[number] | "Cancelled";

export function eventStage(i: ChecklistInput, endsAt: string | null): EventStage {
  if (i.status === "cancelled" || i.status === "dropped") return "Cancelled";
  const start = Date.parse(i.startsAt);
  if (eventOver(i.startsAt, endsAt, i.now)) {
    const open = eventChecklist(i).filter((x) => ["attendance", "photos", "report", "cash"].includes(x.key) && x.state !== "done");
    return open.length || i.belegeMissing > 0 ? "Hand-in" : "Done";
  }
  // Several days (a trip): every day until the end is the event day.
  if (i.now >= start || berlinDate(new Date(i.now).toISOString()) === berlinDate(i.startsAt)) return "Event day";
  if (i.description === "published") return "Description published";
  return i.status === "confirmed" ? "Roster confirmed" : "Planning";
}

export interface StatusEvent {
  title: string;
  startsAt: string;
  endsAt: string | null;
  /** "Import Export (Dachauer Straße 114, 80636 München)"; empty: not set. */
  place: string;
  /** "Meet 18:30 at Hauptbahnhof"; empty: at the venue. */
  meeting: string;
  /** The event's page. */
  url: string;
  /** The photo folder, once it exists. */
  photosUrl: string | null;
  ocs: string[];
  helpers: string[];
}

/** User text inside a card (a subset of HTML). */
const html = (s: string) => s.replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function eventStatus(e: StatusEvent, i: ChecklistInput): StatusContent {
  const stage = eventStage(i, e.endsAt);
  const over = stage === "Hand-in" || stage === "Done";
  const n = STAGES.indexOf(stage as (typeof STAGES)[number]);
  const stageLine = stage === "Cancelled" ? stage : `${stage} (${n + 1} of ${STAGES.length})`;
  const step = nextStep(i, "oc");
  // While the event runs "sign off the list" is not next yet, but it is where the OC works.
  // Done says it all: no "Next: Hand-in complete" under it.
  const next = stage === "Cancelled" || stage === "Done" ? null : `${step.label}${step.due ? ` – due ${formatDateTime(step.due)}` : ""}`;
  // A trip says both days in full, not "Thu, 19 Nov 2026, Thu 08:00 – Sat 19:00".
  const when = e.endsAt && eventDays(e.startsAt, e.endsAt) > 1 ? `${formatDateTime(e.startsAt)} – ${formatDateTime(e.endsAt)}` : `${formatDate(e.startsAt)}, ${eventTimeRange(e.startsAt, e.endsAt)}`;
  const helpers = `${e.helpers.map(plain).join(", ") || "none yet"}${i.helpers < i.helpersNeeded && !over && stage !== "Cancelled" ? ` (${i.helpers} of ${i.helpersNeeded})` : ""}`;
  const ocs = e.ocs.map(plain).join(", ") || "open";
  const photos = i.photos && over ? `${i.photos} in the folder` : null;

  const facts: { icon: string; emoji: string; label: string; text: string }[] = [
    { icon: "event", emoji: "🗓️", label: "When", text: when },
    ...(e.place ? [{ icon: "location_on", emoji: "📍", label: "Where", text: e.place }] : []),
    ...(e.meeting ? [{ icon: "handshake", emoji: "🤝", label: "Meeting point", text: e.meeting }] : []),
    { icon: "person", emoji: "👤", label: "OC", text: ocs },
    { icon: "group", emoji: "🙋", label: "Helpers", text: helpers },
    ...(photos ? [{ icon: "photo_library", emoji: "📸", label: "Photos", text: photos }] : []),
    { icon: "flag", emoji: stage === "Cancelled" ? "🚫" : stage === "Done" ? "✅" : "🚦", label: "Stage", text: stageLine },
    ...(next ? [{ icon: "arrow_forward", emoji: "➡️", label: "Next", text: next }] : []),
  ];
  const links = [
    { label: "Open event", url: e.url },
    { label: "Description", url: `${e.url}/description` },
    { label: "Attendance list", url: `${e.url}/attendance` },
    ...(e.photosUrl ? [{ label: "Photos", url: e.photosUrl }] : []),
    { label: "Hand in", url: `${e.url}/hand-in` },
  ];

  const text = [
    `📌 ${bold(e.title)}`,
    ...facts.map((f) => (["When", "Where", "Meeting point"].includes(f.label) ? `${f.emoji} ${plain(f.text)}` : `${f.emoji} *${f.label}:* ${plain(f.text)}`)),
    "",
    links.map((l) => link(l.url, l.label)).join("  ·  "),
  ].join("\n");

  const card = {
    header: { title: e.title, subtitle: when },
    sections: [
      { widgets: facts.slice(1).map((f) => ({ decoratedText: { startIcon: { materialIcon: { name: f.icon } }, topLabel: f.label, text: html(f.text), wrapText: true } })) },
      { widgets: [{ buttonList: { buttons: links.map((l) => ({ text: l.label, onClick: { openLink: { url: l.url } } })) } }] },
    ],
  };
  return { text, card, fallback: `📌 ${plain(e.title)} – ${stageLine}` };
}
