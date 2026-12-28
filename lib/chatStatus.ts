// The one status message of an event's Chat space (2026-12-25): what, when,
// where, who, the stage and what is open next, with links to the event's
// pages. Kept up to date by editing it (lib/jobs/chatStatus.ts) instead of
// posting news. A card (2026-12-28): the next step with its button on top, then
// the facts, a checklist to unfold and the pages that matter at this stage. The
// text says the same where the Chat app cannot post cards. Pure (tests/unit/chatStatus.test.ts).
import { eventChecklist, nextStep, type ChecklistInput, type ChecklistItem, type NextStep, type StepAnchor } from "@/lib/checklist";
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
  /** Opens the address in Google Maps; null without a full address. */
  mapUrl: string | null;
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
      { widgets: progress(stage, n, step, i.now, e.url) },
      {
        header: "Details",
        widgets: [
          row("event", "When", when),
          ...(e.place ? [row("location_on", "Where", e.place, e.mapUrl ? { text: "Map", url: e.mapUrl } : undefined)] : []),
          ...(e.meeting ? [row("handshake", "Meeting point", e.meeting)] : []),
          row("person", "OC", e.ocs.join(", ") || "Nobody yet", !e.ocs.length && !over && stage !== "Cancelled" ? { text: "See slot", url: e.url } : undefined),
          row("group", i.helpersNeeded ? `Helpers · ${i.helpers} of ${i.helpersNeeded}` : "Helpers", e.helpers.join(", ") || "Nobody yet", i.helpers < i.helpersNeeded && !over && stage !== "Cancelled" ? { text: "See slot", url: e.url } : undefined),
        ],
      },
      ...checklistSection(eventChecklist(i).filter((x) => x.key !== "chat")),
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

/** The top of the card: how far the event is, and the OC's next step with the one button that stands out. */
function progress(stage: EventStage, n: number, step: NextStep, now: number, url: string) {
  if (stage === "Cancelled") return [row("event_busy", "Status", "This event is cancelled")];
  const bar = { decoratedText: { startIcon: { materialIcon: { name: stage === "Done" ? "check_circle" : "flag" } }, topLabel: `Step ${n + 1} of ${STAGES.length}`, text: `<b>${stage}</b>`, bottomLabel: STAGES.map((_, x) => (x <= n ? "●" : "○")).join(" ") } };
  if (stage === "Done") return [bar];
  const late = !!step.due && Date.parse(step.due) < now;
  const next = {
    decoratedText: {
      startIcon: { materialIcon: { name: step.kind === "action" ? "arrow_forward" : step.kind === "waiting" ? "hourglass_empty" : "check" } },
      topLabel: step.kind === "action" ? "Next for the OC" : step.kind === "waiting" ? "Waiting" : "Next",
      text: `<b>${html(step.label)}</b>`,
      wrapText: true,
      ...(step.due && { bottomLabel: late ? `⚠️ Late – was due ${formatDateTime(step.due)}` : `Due ${formatDateTime(step.due)}` }),
    },
  };
  return [bar, next, ...(step.kind === "action" ? [{ buttonList: { buttons: [button(STEP_BUTTON[step.anchor], stepUrl(url, step), "FILLED")] } }] : [])];
}

const MARK: Record<ChecklistItem["state"], string> = { done: "✅", todo: "⬜", late: "⚠️", later: "▫️" };

/** "4 of 7 done", the items folded away below it. */
function checklistSection(items: ChecklistItem[]) {
  if (!items.length) return [];
  const lines = items.map((x) => `${MARK[x.state]} ${html(x.label)}${x.state !== "done" && x.detail ? ` – <i>${html(x.detail)}</i>` : ""}`);
  return [
    {
      collapsible: true,
      uncollapsibleWidgetsCount: 1,
      widgets: [row("checklist", "Checklist", `${items.filter((x) => x.state === "done").length} of ${items.length} done`), { textParagraph: { text: lines.join("<br>") } }],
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
  return [button("Open event", e.url), ...now.filter((b) => b.onClick.openLink.url !== main)];
}
