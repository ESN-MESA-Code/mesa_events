// The one status message of an event's Chat space (2026-12-25): what, when,
// where, who, the stage and what is open next, with links to the event's
// pages. Kept up to date by editing it (lib/jobs/chatStatus.ts) instead of
// posting news. A card (2026-12-28): the facts, what another team still has to
// do, the next step with its button, and the pages that matter at this stage. The
// text says the same where the Chat app cannot post cards. Pure (tests/unit/chatStatus.test.ts).
import { eventChecklist, nextStep, type ChecklistInput, type NextStep, type StepAnchor } from "@/lib/checklist";
import type { RoomStatus } from "@/lib/eventPlanning";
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
  /** The category's emoji, before the title; empty: none. */
  emoji: string;
  startsAt: string;
  endsAt: string | null;
  /** "Import Export (Dachauer Straße 114, 80636 München)"; empty: not set. */
  place: string;
  /** "Meet 18:30 at Hauptbahnhof"; empty: at the venue. */
  meeting: string;
  /** Opens the address in Google Maps; null without a full address. */
  mapUrl: string | null;
  /** The event's page. */
  url: string;
  /** The event's workspace in Drive, once it exists. */
  workspaceUrl: string | null;
  /** The latest room request; null: none, or taken back. */
  room: RoomStatus | null;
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

  const status = teamStatus(i, e.room, step);

  const facts: { icon: string; emoji: string; label: string; text: string }[] = [
    { icon: "event", emoji: "🗓️", label: "When", text: when },
    ...(e.place ? [{ icon: "location_on", emoji: "📍", label: "Where", text: e.place }] : []),
    ...(e.meeting ? [{ icon: "handshake", emoji: "🤝", label: "Meeting point", text: e.meeting }] : []),
    { icon: "person", emoji: "👤", label: "OC", text: ocs },
    { icon: "group", emoji: "🙋", label: "Helpers", text: helpers },
    ...(photos ? [{ icon: "photo_library", emoji: "📸", label: "Photos", text: photos }] : []),
    { icon: "flag", emoji: stage === "Cancelled" ? "🚫" : stage === "Done" ? "✅" : "🚦", label: "Stage", text: stageLine },
    ...(status ? [{ icon: status.icon, emoji: status.emoji, label: status.label, text: status.text }] : []),
    ...(next && !(status && step.kind === "waiting") ? [{ icon: "arrow_forward", emoji: "➡️", label: "Next", text: next }] : []),
  ];
  const links = [
    { label: "Open event", url: e.url },
    { label: "Description", url: `${e.url}/description` },
    { label: "Attendance list", url: `${e.url}/attendance` },
    ...(e.photosUrl ? [{ label: "Photos", url: e.photosUrl }] : []),
    { label: "Hand in", url: `${e.url}/hand-in` },
    ...(e.workspaceUrl ? [{ label: "Drive folder", url: e.workspaceUrl }] : []),
  ];

  const text = [
    `📌 ${bold(e.title)}`,
    ...facts.map((f) => (["When", "Where", "Meeting point"].includes(f.label) ? `${f.emoji} ${plain(f.text)}` : `${f.emoji} *${f.label}:* ${plain(f.text)}`)),
    "",
    links.map((l) => link(l.url, l.label)).join("  ·  "),
  ].join("\n");

  // Everything once (2026-12-28): how far it is, the facts, where it hangs, the next step.
  const open = !over && stage !== "Cancelled";
  const card = {
    // Google fixes the title's size: a picture, the emoji and no second line make it stand out.
    header: {
      title: `${stage === "Cancelled" ? "🚫" : e.emoji || "📌"} ${e.title}`,
      imageUrl: new URL("/apple-icon.png", e.url).href,
      imageType: "CIRCLE",
      imageAltText: "MESA Events",
    },
    sections: [
      { widgets: [stage === "Cancelled" ? row("event_busy", "Status", "This event is cancelled") : bar(stage, n)] },
      {
        widgets: [
          row("event", "When", when),
          ...(e.place ? [row("location_on", "Where", e.place, e.mapUrl ? { text: "Map", url: e.mapUrl } : undefined)] : []),
          ...(e.meeting ? [row("handshake", "Meeting point", e.meeting)] : []),
          row("person", "OC", e.ocs.join(", ") || "Nobody yet", !e.ocs.length && open ? { text: "See slot", url: e.url } : undefined),
          row("group", i.helpersNeeded ? `Helpers · ${i.helpers} of ${i.helpersNeeded}` : "Helpers", e.helpers.join(", ") || "Nobody yet", i.helpers < i.helpersNeeded && open ? { text: "See slot", url: e.url } : undefined),
        ],
      },
      ...now(e, i, stage, step, status),
      { widgets: [{ buttonList: { buttons: pages(e, stage, step) } }] },
    ],
  };
  return { text, card, fallback: `📌 ${plain(e.title)} – ${stageLine}` };
}

const button = (text: string, url: string, type: "FILLED" | "OUTLINED" | "BORDERLESS" = "OUTLINED") => ({ text, type, onClick: { openLink: { url } } });

/** One fact: icon, small label, text – and at most one button beside it. */
const row = (icon: string, topLabel: string, text: string, action?: { text: string; url: string }) => ({
  decoratedText: { startIcon: { materialIcon: { name: icon } }, topLabel, text: html(text), wrapText: true, ...(action && { button: button(action.text, action.url, "BORDERLESS") }) },
});

/** What the button of the next step says. */
const STEP_BUTTON: Record<StepAnchor, string> = {
  decide: "Decide",
  budget: "Open the budget",
  "chat-space": "Open event",
  description: "Open the description",
  "sign-off": "Open the attendance list",
  "hand-in-status": "Open the hand-in",
  "register-receipt": "Register a receipt",
  "your-receipts": "Open the hand-in",
  event: "Open event",
  "cash-box": "Open the cash box",
  series: "Choose the series",
};

const stepUrl = (url: string, step: NextStep) => `${url}${step.tab ? `/${step.tab}` : ""}#${step.anchor}`;

/** How far the event is: "● ● ○ ○ ○ ○". */
const bar = (stage: EventStage, n: number) => ({
  decoratedText: { startIcon: { materialIcon: { name: stage === "Done" ? "check_circle" : "flag" } }, topLabel: `Step ${n + 1} of ${STAGES.length}`, text: `<b>${stage}</b>`, bottomLabel: STAGES.map((_, x) => (x <= n ? "●" : "○")).join(" ") },
});

/** What another team has to do, or answered: the one line that matters now. */
export interface TeamStatus {
  icon: string;
  emoji: string;
  label: string;
  text: string;
}

/**
 * Review, Finance and room in one line (2026-12-28). An answer that needs the
 * team comes first; else everything still waited for. Null when nothing is
 * open, or when the OC's next step says it already.
 */
export function teamStatus(i: ChecklistInput, room: RoomStatus | null, step: NextStep): TeamStatus | null {
  if (["cancelled", "dropped"].includes(i.status) || Date.parse(i.startsAt) <= i.now) return null;
  const own = step.kind === "action" ? step.anchor : null;
  if (i.description === "changes_requested" && own !== "description") return { icon: "rate_review", emoji: "✍️", label: "Description", text: "Comms asked for changes" };
  if (i.budget === "discussing" && own !== "budget") return { icon: "forum", emoji: "💶", label: "Budget", text: "Finance wants to talk about it" };
  if (i.budget === "declined" && own !== "budget") return { icon: "euro", emoji: "💶", label: "Budget", text: "Not approved by Finance yet" };
  if (room === "declined") return { icon: "meeting_room", emoji: "🏫", label: "Room", text: "HR could not book a room" };
  const waiting = [
    i.description === "submitted" && "Comms reviews the description",
    i.budget === "submitted" && "Finance checks the budget",
    room === "requested" && "HR books the room",
  ].filter((x): x is string => !!x);
  return waiting.length ? { icon: "hourglass_empty", emoji: "⏳", label: "Waiting for", text: waiting.join(" · ") } : null;
}

/** Where it hangs and the OC's next step, with the one button that stands out. */
function now(e: StatusEvent, i: ChecklistInput, stage: EventStage, step: NextStep, status: TeamStatus | null) {
  if (stage === "Cancelled" || stage === "Done") return [];
  const late = !!step.due && Date.parse(step.due) < i.now;
  const next = {
    decoratedText: {
      startIcon: { materialIcon: { name: step.kind === "action" ? "arrow_forward" : step.kind === "waiting" ? "hourglass_empty" : "check" } },
      topLabel: step.kind === "action" ? "Next step for the OC" : step.kind === "waiting" ? "Waiting" : "Next",
      text: `<b>${html(step.label)}</b>`,
      wrapText: true,
      ...(step.due && { bottomLabel: late ? `⚠️ Late – was due ${formatDateTime(step.due)}` : `Due ${formatDateTime(step.due)}` }),
    },
  };
  return [
    {
      widgets: [
        ...(status ? [row(status.icon, status.label, status.text)] : []),
        // "Description is with Comms" is what the status says.
        ...(status && step.kind === "waiting" ? [] : [next]),
        ...(step.kind === "action" ? [{ buttonList: { buttons: [button(STEP_BUTTON[step.anchor], stepUrl(e.url, step), "FILLED")] } }] : []),
      ],
    },
  ];
}

/** The pages that matter now – not the one the next step's button opens already. */
function pages(e: StatusEvent, stage: EventStage, step: NextStep) {
  const main = step.kind === "action" ? stepUrl(e.url, step).split("#")[0] : null;
  const after = [button("Hand-in", `${e.url}/hand-in`), ...(e.photosUrl ? [button("Photos", e.photosUrl)] : [])];
  const now =
    stage === "Cancelled" ? []
    : stage === "Event day" ? [button("Attendance list", `${e.url}/attendance`), button("Description", `${e.url}/description`), ...(e.photosUrl ? [button("Photos", e.photosUrl)] : [])]
    : stage === "Hand-in" || stage === "Done" ? after
    : [button("Description", `${e.url}/description`)];
  return [button("Open event", e.url), ...now.filter((b) => b.onClick.openLink.url !== main), ...(e.workspaceUrl ? [button("Drive folder", e.workspaceUrl)] : [])];
}
