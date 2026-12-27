// The per-event checklist: what still has to happen, from planning to the
// hand-in, each item linked to the event tab where it is done. And the one
// next step for the OC or a helper (event page banner, Home). Pure, so the
// rules are tested (tests/unit/checklist.test.ts).
import { plural } from "@/lib/plural";

/** The event's tabs: "" is the overview. */
export type EventTab = "" | "description" | "attendance" | "hand-in" | "cash" | "playbook";

/** Ids of the sections the next step points to (review 2026-10-29 B4). */
export type StepAnchor = "decide" | "budget" | "chat-space" | "description" | "sign-off" | "hand-in-status" | "register-receipt" | "your-receipts" | "event" | "cash-box" | "series";

export interface ChecklistInput {
  status: string;
  startsAt: string;
  now: number;
  hasOc: boolean;
  helpers: number;
  helpersNeeded: number;
  chatSpace: "none" | "requested" | "created";
  description: "missing" | "draft" | "submitted" | "changes_requested" | "approved" | "published";
  descriptionDeadline: string | null;
  listSignedOff: boolean;
  /** Files in the event's Drive folder when last counted (null: not counted yet). */
  photos: number | null;
  /** At least one file in the folder, or ticked by hand (lib/photos.ts photosIn). */
  photosIn: boolean;
  /** Nobody took photos, said so on the hand-in (round 2026-11-07). */
  noPhotos?: boolean;
  /** The OC's event report after the event (ESN Activities) is in. */
  reportIn: boolean;
  receipts: number;
  /** The whole team's paper Belege not handed to Finance yet. */
  belegeMissing: number;
  /** Of those, the ones of the member the next step is for (usability review #5). */
  myBelegeMissing: number;
  /**
   * The event's cash box (review 2026-12-12): none used, counted but not
   * signed off by the OC yet, or signed off. Optional for older callers.
   */
  cashBox?: "none" | "open" | "closed";
  /**
   * The event's budget (round 2026-12-19): Finance approves it before Comms
   * approves the description. Optional for older callers (then not shown).
   */
  budget?: "missing" | "draft" | "submitted" | "approved" | "declined" | "discussing";
  /** The series its Drive workspace belongs to (2026-12-27); without one there is no workspace. Not set: nothing to choose. */
  series?: "missing" | "chosen";
}

const BUDGET_DETAIL: Record<NonNullable<ChecklistInput["budget"]>, string> = {
  missing: "propose price and costs",
  draft: "draft – not sent to Finance",
  submitted: "waiting for Finance",
  approved: "",
  declined: "Finance declined – change it",
  discussing: "Finance wants to talk – see the Chat space",
};

export interface ChecklistItem {
  key: string;
  label: string;
  state: "done" | "todo" | "late" | "later";
  detail?: string;
  /** Where it is done. */
  tab: EventTab;
  /** Deadline (ISO), while not done. */
  due?: string;
}

export function eventChecklist(i: ChecklistInput): ChecklistItem[] {
  const started = Date.parse(i.startsAt) <= i.now;
  const descriptionDone = i.description === "published";
  const deadlinePassed = i.descriptionDeadline !== null && Date.parse(i.descriptionDeadline) < i.now;
  const items: ChecklistItem[] = [
    {
      key: "team",
      label: "Team complete",
      state: i.hasOc && i.helpers >= i.helpersNeeded ? "done" : started ? "late" : "todo",
      detail: `${i.hasOc ? "OC" : "no OC"} · ${i.helpers}/${i.helpersNeeded} helpers`,
      tab: "",
    },
    {
      key: "chat",
      label: "Chat space",
      state: i.chatSpace === "created" ? "done" : i.chatSpace === "requested" ? "todo" : "later",
      detail: i.chatSpace === "requested" ? "being created" : i.chatSpace === "none" ? "after the roster is confirmed" : undefined,
      tab: "",
    },
    ...(i.budget
      ? [
          {
            key: "budget",
            label: "Budget approved by Finance",
            state: i.budget === "approved" ? ("done" as const) : started ? ("late" as const) : ("todo" as const),
            detail: BUDGET_DETAIL[i.budget] || undefined,
            tab: "" as const,
          },
        ]
      : []),
    {
      key: "description",
      label: "Description published",
      state: descriptionDone ? "done" : deadlinePassed || started ? "late" : "todo",
      detail: descriptionDone ? undefined : `${i.description === "missing" ? "not started" : i.description.replace(/_/g, " ")}${started ? " · the event already started" : ""}`,
      tab: "description",
      due: descriptionDone || started || !i.descriptionDeadline ? undefined : i.descriptionDeadline,
    },
    ...(i.series
      ? [
          {
            key: "series",
            label: "Drive workspace has its place",
            state: i.series === "chosen" ? ("done" as const) : started ? ("late" as const) : ("todo" as const),
            detail: i.series === "chosen" ? undefined : "choose the series – until then there is no workspace",
            tab: "description" as const,
          },
        ]
      : []),
    {
      key: "attendance",
      label: "Attendance list signed off",
      state: i.listSignedOff ? "done" : started ? "todo" : "later",
      detail: i.listSignedOff || started ? undefined : "opens on the day",
      tab: "attendance",
    },
    {
      key: "photos",
      label: "Photos in Drive",
      state: i.photosIn ? "done" : started ? "todo" : "later",
      detail: i.photos ? `${i.photos} in the folder` : i.noPhotos ? "no photos taken" : i.photosIn ? "ticked by hand" : started ? undefined : "after the event",
      tab: "hand-in",
    },
    {
      key: "report",
      label: "Event report written",
      state: i.reportIn ? "done" : started ? "todo" : "later",
      detail: i.reportIn ? undefined : started ? "participants and results, for ESN Activities" : "after the event",
      tab: "hand-in",
    },
    {
      key: "receipts",
      label: "Paper receipts handed to Finance",
      state: i.belegeMissing > 0 ? "todo" : i.receipts > 0 ? "done" : started ? "todo" : "later",
      detail: i.receipts ? `${plural(i.receipts, "receipt")}${i.belegeMissing ? `, ${plural(i.belegeMissing, "paper receipt")} missing` : ""}` : "none registered",
      tab: "hand-in",
    },
    // Only when a cash box was used (review 2026-12-12): Finance waits for the OC's sign-off.
    ...(i.cashBox && i.cashBox !== "none"
      ? [{ key: "cash", label: "Cash box signed off", state: i.cashBox === "closed" ? ("done" as const) : ("todo" as const), detail: i.cashBox === "open" ? "count at the end, then the OC signs it off" : undefined, tab: "cash" as const }]
      : []),
  ];
  // Cancelled or dropped events only need the money sorted out.
  if (i.status === "cancelled" || i.status === "dropped") return items.filter((x) => x.key === "receipts" && i.receipts > 0);
  return items;
}

export function checklistDone(items: ChecklistItem[]): boolean {
  return items.every((x) => x.state === "done");
}

export interface NextStep {
  label: string;
  /** The label in a few words, for the cards on My events (2026-12-22); the label itself when it is short already. */
  short?: string;
  tab: EventTab;
  /** The element on the tab where it is done (an id; the banner scrolls there on that tab). */
  anchor: StepAnchor;
  /** Deadline (ISO). */
  due?: string;
  /** What happens when the deadline passes (DEADLINE_CANCELS). */
  dueNote?: string;
  /** action: theirs to do · waiting: on someone else · done: nothing left. */
  kind: "action" | "waiting" | "done";
}

/**
 * After the description deadline the event counts as late: the OC is
 * reminded and the Events team decides whether it still runs (round
 * 2026-12-19: no automatic cancelling any more).
 */
export const DEADLINE_CANCELS = "after that it is late and the Events team decides whether it still runs";

/** The same note once the deadline has passed. */
export const DEADLINE_PASSED = "it is late – send it now, the Events team may cancel the event";

const CHOOSE_SERIES: NextStep = { label: "Choose the series, so that the event gets its workspace in Drive", short: "Choose the series", tab: "description", anchor: "series", kind: "action" };

/**
 * The one thing the OC (or a helper) should do next for this event, in the
 * order the event needs it.
 */
export function nextStep(i: ChecklistInput, role: "oc" | "helper"): NextStep {
  const started = Date.parse(i.startsAt) <= i.now;
  // Only the member's own Belege are theirs to hand in; the rest of the team's are waited for (usability review #5).
  const mine = Math.min(i.myBelegeMissing, i.belegeMissing);
  const others = i.belegeMissing - mine;
  const othersWaiting: NextStep = {
    label: `The rest of the team still has to hand in ${plural(others, "paper receipt")} – remind them in the Chat space`,
    short: `Team still owes ${plural(others, "receipt")}`,
    tab: "hand-in",
    anchor: "hand-in-status",
    kind: "waiting",
  };
  if (i.status === "cancelled" || i.status === "dropped") {
    if (mine > 0) return { label: "Hand your paper receipts to Finance", short: "Receipts to Finance", tab: "hand-in", anchor: "your-receipts", kind: "action" };
    if (others > 0 && role === "oc") return othersWaiting;
    return { label: "Event cancelled – nothing left to do", short: "Cancelled", tab: "", anchor: "event", kind: "done" };
  }
  if (role === "helper") {
    // No Chat space yet (review 2026-12-12): don't send the helper looking for one.
    if (!started && i.chatSpace !== "created") return { label: "Help at the event – the Chat space with the meeting point opens when the roster is confirmed", short: "Help – Chat space comes later", tab: "", anchor: "chat-space", kind: "waiting" };
    if (!started) return { label: "Help at the event – meeting point and plans are in the Chat space", short: "Help – plans in the Chat space", tab: "", anchor: "chat-space", kind: "waiting" };
    if (mine > 0) return { label: "Hand the paper receipts to Finance", short: "Receipts to Finance", tab: "hand-in", anchor: "your-receipts", kind: "action" };
    return { label: "Paid for something? Register the receipt", short: "Register a receipt", tab: "hand-in", anchor: "register-receipt", kind: "done" };
  }
  if (i.status === "understaffed" && !started) return { label: "Decide: run under-staffed or cancel?", short: "Under-staffed: run or cancel?", tab: "", anchor: "decide", kind: "action" };
  if (!started) {
    if (i.description === "missing" || i.description === "draft") {
      return {
        label: "Write the description",
        tab: "description",
        anchor: "description",
        due: i.descriptionDeadline ?? undefined,
        dueNote: i.descriptionDeadline ? DEADLINE_CANCELS : undefined,
        kind: "action",
      };
    }
    if (i.description === "changes_requested") {
      return { label: "Fix the description (Comms asked for changes)", short: "Fix the description", tab: "description", anchor: "description", due: i.descriptionDeadline ?? undefined, kind: "action" };
    }
    // The post needs Finance's yes to the budget (round 2026-12-19; Comms may approve before, 2026-12-20).
    if (i.budget === "missing" || i.budget === "draft" || i.budget === "declined") {
      return { label: i.budget === "declined" ? "Change the budget (Finance declined it)" : "Propose the budget to Finance", short: i.budget === "declined" ? "Change the budget" : "Propose the budget", tab: "", anchor: "budget", kind: "action" };
    }
    // Comms may approve before Finance; the post then waits for Finance (round 2026-12-20).
    if ((i.description === "submitted" || i.description === "approved") && i.budget === "discussing") return { label: "Finance wants to talk about the budget – see the Chat space", short: "Talk budget with Finance", tab: "", anchor: "budget", kind: "action" };
    if (i.series === "missing") return CHOOSE_SERIES;
    if (i.description === "submitted" && i.budget === "submitted") return { label: "Description and budget are with Comms and Finance", short: "With Comms and Finance", tab: "description", anchor: "description", kind: "waiting" };
    if (i.description === "approved" && i.budget === "submitted") return { label: "Comms approved – the post waits for Finance's OK on the pricing", short: "Waiting for Finance", tab: "description", anchor: "description", kind: "waiting" };
    if (i.description === "submitted" || i.description === "approved") return { label: "Description is with Comms", short: "With Comms", tab: "description", anchor: "description", kind: "waiting" };
    return { label: "All set – the attendance list opens on the day", short: "All set", tab: "attendance", anchor: "sign-off", kind: "done" };
  }
  if (!i.listSignedOff) return { label: "Sign off the attendance list", short: "Sign off attendance", tab: "attendance", anchor: "sign-off", kind: "action" };
  // A cash box left open keeps Finance waiting (review 2026-12-12).
  if (i.cashBox === "open") return { label: "Count and sign off the cash box", short: "Sign off the cash box", tab: "cash", anchor: "cash-box", kind: "action" };
  if (!i.photosIn || !i.reportIn || mine > 0) return { label: handInLabel(i, mine), short: handInShort(i, mine), tab: "hand-in", anchor: "hand-in-status", kind: "action" };
  if (i.series === "missing") return CHOOSE_SERIES;
  if (others > 0) return othersWaiting;
  return { label: "Hand-in complete", tab: "hand-in", anchor: "hand-in-status", kind: "done" };
}

/** "Upload the photos to Drive, write the event report and hand in your paper receipts" – what is still open. */
function handInLabel(i: ChecklistInput, mine: number): string {
  const parts = [!i.photosIn && "upload the photos to Drive", !i.reportIn && "write the event report", mine > 0 && "hand in your paper receipts"].filter((x): x is string => !!x);
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Hand in photos, report" – handInLabel in a few words. */
function handInShort(i: ChecklistInput, mine: number): string {
  return `Hand in ${[!i.photosIn && "photos", !i.reportIn && "report", mine > 0 && "receipts"].filter(Boolean).join(", ")}`;
}

export const TAB_LABEL: Record<EventTab, string> = { "": "Overview", description: "Description", attendance: "Attendance", "hand-in": "Hand-in", cash: "Cash", playbook: "Playbook" };

/**
 * Where the next-step banner leads (review 2026-10-29 B4): to the step's tab
 * and section, or – on that tab already – just down to the section.
 */
export function stepLink(eventId: string, step: Pick<NextStep, "tab" | "anchor">, pathname: string): { href: string; label: string } {
  const tabPath = `/events/${eventId}${step.tab ? `/${step.tab}` : ""}`;
  return pathname === tabPath ? { href: `#${step.anchor}`, label: "Go to it ↓" } : { href: `${tabPath}#${step.anchor}`, label: `${TAB_LABEL[step.tab]} →` };
}

/**
 * Who decides whether an under-staffed event runs, said to the one reading
 * (review 2026-10-29 B6): the OC; without an OC, the Events team.
 */
export function understaffedNote(hasOc: boolean, viewer: "oc" | "events" | "other"): string {
  if (!hasOc) {
    return viewer === "events"
      ? "Without an OC the Events team decides: find an OC (an open slot or the roster) so it can run, or cancel it."
      : "Without an OC the Events team decides whether it runs.";
  }
  if (viewer === "oc") return "As OC you can run it as it is, or ask the Events team to cancel it.";
  if (viewer === "events") return "The OC decides whether it runs; the Events team can decide in their place.";
  return "The OC decides whether it runs.";
}
