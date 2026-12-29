// The big picture: how one month of ESN events runs at MESA, from an idea
// to the payout – who does what, when, and where MESA keeps it. Shown first
// in the Academy (/academy/big-picture) and as the workshop's second slide;
// each step links to the mission that practises it in the app.
//
// The page is this matrix and nothing beside it says the same again: a team's
// work is its row, a stage of an event's life is its column.
import type { AppRole } from "@/lib/roles";
import { DEFAULT_TIMELINE, ROSTER_DAYS, type TimelineDays } from "@/lib/timeline";
import type { MissionId } from "./types";

export type LaneId = "members" | "events" | "staff" | "comms" | "finance" | "board";

export interface Lane {
  id: LaneId;
  name: string;
  /** Who that is, in a few words. */
  who: string;
  emoji: string;
  /** The team's own page, linked for whoever has one of the roles. */
  page?: TeamPage;
}

export interface TeamPage {
  href: string;
  roles: AppRole[];
}

export const LANES: Lane[] = [
  { id: "members", name: "Every member", who: "That's you", emoji: "🙋" },
  { id: "events", name: "Events team", who: "Plans the month", emoji: "🗓️", page: { href: "/team/events", roles: ["events"] } },
  { id: "staff", name: "OC & helpers", who: "The OC organises one event, helpers help on the day", emoji: "🎯" },
  { id: "comms", name: "Comms", who: "Texts and advertising", emoji: "📣", page: { href: "/team/comms", roles: ["comms"] } },
  { id: "finance", name: "Finance", who: "Prices and paying back", emoji: "💶", page: { href: "/team/finance", roles: ["finance"] } },
  { id: "board", name: "Executive board", who: "The section as a whole", emoji: "🧭", page: { href: "/team/shared", roles: ["executive", "board"] } },
];

export interface Phase {
  id: string;
  name: string;
  /** When, by default (the dates are an admin setting). */
  when: string;
  /** The month the events are planned in, or the month they happen. */
  month: "before" | "event";
}

const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** The columns, with the days set in MESA (Admin; a single month can have its own). */
export const phases = (d: TimelineDays): Phase[] => [
  { id: "ideas", name: "Ideas", when: `by the ${nth(d.ideasDue)}`, month: "before" },
  { id: "form", name: "Volunteer form", when: `${nth(d.formOpens)} – ${nth(d.formCloses)}`, month: "before" },
  { id: "roster", name: "Roster", when: `about the ${nth(d.formCloses + ROSTER_DAYS)}`, month: "before" },
  { id: "description", name: "Description & price", when: `by the ${nth(d.descriptionsDue)}`, month: "before" },
  { id: "day", name: "Publish & run", when: "up to the event day", month: "event" },
  { id: "after", name: "Hand-in & payout", when: "after the event", month: "event" },
];

/** With MESA's usual days: for the workshop's slides. */
export const PHASES = phases(DEFAULT_TIMELINE);

export interface FlowStep {
  id: string;
  lane: LaneId;
  phase: string;
  title: string;
  /** What happens, in one or two sentences. */
  detail: string;
  /** Where it lives in MESA. */
  where: string;
  /** The mission part that explains it (members' steps), if any. */
  learn?: { mission: MissionId; part: string };
}

export const STEPS: FlowStep[] = [
  {
    id: "propose",
    lane: "members",
    phase: "ideas",
    title: "Propose an idea",
    detail: "Any member can propose an event: what it is, why internationals would love it, what it roughly costs. You usually become its OC.",
    where: "Ideas → Propose an idea",
    learn: { mission: "events", part: "idea" },
  },
  {
    id: "schedule",
    lane: "events",
    phase: "ideas",
    title: "Build the month",
    detail: "The Events team accepts ideas, moves or merges them, or says “Not this time”. That makes next month's schedule.",
    where: "Team → Events",
  },
  {
    id: "open-form",
    lane: "events",
    phase: "form",
    title: "Open the volunteer form",
    detail: "The form opens by itself, with every event of the schedule.",
    where: "Team → Events",
  },
  {
    id: "answer-form",
    lane: "members",
    phase: "form",
    title: "Fill in the volunteer form",
    detail: "Say how much you'd like to be OC or helper at each event, and how many events you can do. You submit once.",
    where: "Volunteer → ESN events",
    learn: { mission: "events", part: "form" },
  },
  {
    id: "allocate",
    lane: "events",
    phase: "roster",
    title: "Put the teams together",
    detail: "MESA suggests who does what from the answers. The Events team adjusts it and confirms the roster.",
    where: "Team → Events → Roster",
  },
  {
    id: "team-up",
    lane: "staff",
    phase: "roster",
    title: "Meet your team",
    detail: "The event appears on My events, and the team gets its own Google Chat space.",
    where: "My events, and the event's Chat space",
    learn: { mission: "teamwork", part: "responsibilities" },
  },
  {
    id: "write",
    lane: "staff",
    phase: "description",
    title: "Write the description, set the price",
    detail: "The OC writes the text participants will read and sets the price.",
    where: "Event → Description",
    learn: { mission: "teamwork", part: "description" },
  },
  {
    id: "review",
    lane: "comms",
    phase: "description",
    title: "Check the text",
    detail: "Comms approves the text or sends it back with a comment.",
    where: "Team → Comms",
  },
  {
    id: "budget",
    lane: "finance",
    phase: "description",
    title: "Approve the price",
    detail: "Finance approves the price, declines it, or talks it over with the event's team.",
    where: "Team → Finance → Event budgets",
  },
  {
    id: "publish",
    lane: "comms",
    phase: "day",
    title: "Post & advertise",
    detail: "With both approvals MESA posts the text to the event's Chat space. Comms sets up registration on pretix and advertises the event.",
    where: "Team → Comms",
  },
  {
    id: "esn",
    lane: "board",
    phase: "day",
    title: "Put it on ESN Activities",
    detail: "The executive board puts the month's events on ESN Activities.",
    where: "Team → ESN Activities",
  },
  {
    id: "claim",
    lane: "members",
    phase: "day",
    title: "Take an open slot",
    detail: "Someone dropped out, or a place stayed free? Any member can claim it.",
    where: "Home → Help wanted, and the Calendar",
    learn: { mission: "events", part: "claim" },
  },
  {
    id: "changes",
    lane: "events",
    phase: "day",
    title: "Decide on changes",
    detail: "If an event has to move or can't take place, the Events team decides. When helpers are missing, the OC can run it anyway or ask to cancel it.",
    where: "Team → Events",
  },
  {
    id: "run",
    lane: "staff",
    phase: "day",
    title: "Run the event",
    detail: "Participants sign in from a QR code, which counts towards ESN's funding. If the team sells something, it counts the cash box. The OC signs both off.",
    where: "Event → Attendance and Cash",
    learn: { mission: "teamwork", part: "event-day" },
  },
  {
    id: "handin",
    lane: "staff",
    phase: "after",
    title: "Hand in",
    detail: "Photos, everyone's receipts and the OC's report, best on the same evening. The OC also asks participants for feedback and leaves notes for the next team in the Playbook.",
    where: "Event → Hand-in, Feedback and Playbook",
    learn: { mission: "teamwork", part: "hand-in" },
  },
  {
    id: "money",
    lane: "members",
    phase: "after",
    title: "Get your money back",
    detail: "Paid for something? Register the receipt and hand in the paper.",
    where: "Expenses, or the event's Hand-in",
    learn: { mission: "money", part: "register" },
  },
  {
    id: "receipts",
    lane: "finance",
    phase: "after",
    title: "Check & pay out",
    detail: "Finance checks the paper receipts and the cash boxes, and pays people back once a month.",
    where: "Team → Finance",
  },
  {
    id: "thanks",
    lane: "members",
    phase: "after",
    title: "Say thank you",
    detail: "Someone made it a good evening? Send them a sugar note. Then it starts again, with the next idea.",
    where: "Sugar → Thank someone",
    learn: { mission: "community", part: "sugar" },
  },
  {
    id: "overview",
    lane: "board",
    phase: "after",
    title: "Keep the overview",
    detail: "The executive board sees how the month went: members, reliability, attendance.",
    where: "Team → Team dashboard",
  },
];

/** What runs beside the month, and the two teams that have no row in it (HR, IT). */
export const SIDE_TRACKS: Array<{ id: string; title: string; emoji: string; who: string; text: string; where: string; page?: TeamPage }> = [
  {
    id: "trips",
    title: "Trips & big events",
    emoji: "🚌",
    who: "Events team",
    text: "Planned separately, often months ahead. Members say that they'd like to help, and the Events team picks the team. Finance approves the whole budget. From the description on, it goes like any other event.",
    where: "Volunteer → Trips & big events",
  },
  {
    id: "internal",
    title: "Office hours & Stammtisch",
    emoji: "☕",
    who: "HR",
    text: "HR plans them, together with the other internal events, and handles room requests. Members put themselves down for a date, without a form.",
    where: "Volunteer → Office hours & Stammtisch",
    page: { href: "/team/internal", roles: ["hr", "board"] },
  },
  {
    id: "app",
    title: "MESA, the app",
    emoji: "🛠️",
    who: "IT",
    text: "IT looks after roles and settings, and reads what you send about the app.",
    where: "Feedback, at the top of every page",
    page: { href: "/admin", roles: ["admin"] },
  },
];

export const lane = (id: LaneId) => LANES.find((l) => l.id === id)!;
export const stepsIn = (laneId: LaneId, phaseId: string) => STEPS.filter((s) => s.lane === laneId && s.phase === phaseId);
