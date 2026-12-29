// The big picture: how one month of ESN events runs at MESA, from an idea
// to the payout – who does what, when, and where MESA keeps it. Shown first
// in the Academy (/academy/big-picture) and as the workshop's second slide;
// each step links to the mission that practises it in the app.
//
// Verified against the code (round 2026-12-20): the fixed dates are
// lib/timeline.ts (DEFAULT_TIMELINE, an admin setting), the steps are the
// cycle (lib/cycle.ts), the description editor and its pricing stage, the
// budget approval (Finance), the publishing that waits for
// Finance, ESN Activities by the executive board, hand-in and claims.
import type { MissionId } from "./types";

export type LaneId = "members" | "events" | "staff" | "comms" | "finance" | "board";

export interface Lane {
  id: LaneId;
  name: string;
  /** Who that is, in a few words. */
  who: string;
  emoji: string;
}

export const LANES: Lane[] = [
  { id: "members", name: "Every member", who: "You – propose, volunteer, thank", emoji: "🙋" },
  { id: "events", name: "Events team", who: "Plans the month and the roster", emoji: "🗓️" },
  { id: "staff", name: "OC & helpers", who: "Run one event, start to finish", emoji: "🎯" },
  { id: "comms", name: "Comms", who: "Review, post, advertise", emoji: "📣" },
  { id: "finance", name: "Finance", who: "Prices, rules, receipts, payouts", emoji: "💶" },
  { id: "board", name: "Executive board", who: "ESN Activities, the overview", emoji: "🧭" },
];

export interface Phase {
  id: string;
  name: string;
  /** When, by default (the dates are an admin setting). */
  when: string;
  /** The month the events are planned in, or the month they happen. */
  month: "before" | "event";
}

export const PHASES: Phase[] = [
  { id: "ideas", name: "Ideas", when: "by the 7th", month: "before" },
  { id: "form", name: "Schedule & volunteer form", when: "7th – 15th", month: "before" },
  { id: "roster", name: "Roster", when: "about the 17th", month: "before" },
  { id: "description", name: "Description & price", when: "by the 20th", month: "before" },
  { id: "day", name: "Publish & run", when: "up to the event day", month: "event" },
  { id: "after", name: "Hand-in & payout", when: "after the event", month: "event" },
];

export interface FlowStep {
  id: string;
  lane: LaneId;
  phase: string;
  title: string;
  /** What happens, in one or two sentences. */
  detail: string;
  /** Where it lives in MESA. */
  where: string;
  /** The mission that practises it (members' steps), if any. */
  mission?: MissionId;
}

export const STEPS: FlowStep[] = [
  {
    id: "propose",
    lane: "members",
    phase: "ideas",
    title: "Propose an idea",
    detail: "Any member pitches an event: what it is, why internationals would love it, rough costs. By default you become its OC.",
    where: "Ideas → Propose an idea",
    mission: "events",
  },
  {
    id: "schedule",
    lane: "events",
    phase: "ideas",
    title: "Build the month",
    detail: "The Events team accepts, merges or says “Not this time” to each idea (with a note), adds events and sets their type.",
    where: "Team → Events → the month",
  },
  {
    id: "open-form",
    lane: "events",
    phase: "form",
    title: "Volunteer form opens",
    detail: "On the 10th at 09:00 the month's volunteer form opens by itself, with every event of the schedule.",
    where: "Team → Events (opens automatically)",
  },
  {
    id: "answer-form",
    lane: "members",
    phase: "form",
    title: "Answer the volunteer form",
    detail: "Say how keen you are to be OC or helper at each event, and how many events you can do. You submit once – then it's locked.",
    where: "Volunteer → ESN events",
    mission: "events",
  },
  {
    id: "allocate",
    lane: "events",
    phase: "roster",
    title: "Allocate & confirm the roster",
    detail: "After the 15th the allocation places people from the answers in one click; the Events team adjusts and confirms the roster.",
    where: "Team → Events → Roster",
  },
  {
    id: "team-up",
    lane: "staff",
    phase: "roster",
    title: "Your event team forms",
    detail: "Confirmed OCs and helpers see the event in My events, and the event's Google Chat space opens with a welcome message.",
    where: "My events · the event page · Chat space",
    mission: "teamwork",
  },
  {
    id: "write",
    lane: "staff",
    phase: "description",
    title: "Write the description & set the price",
    detail: "The OC writes the post with MESA's template, sets the pricing (price, ESNcard price, expected return) for Finance, and submits the text for Comms review.",
    where: "Event → Description",
    mission: "teamwork",
  },
  {
    id: "review",
    lane: "comms",
    phase: "description",
    title: "Review the description",
    detail: "Comms approves the text or sends it back with a comment the OC sees on the same page.",
    where: "Team → Comms",
  },
  {
    id: "budget",
    lane: "finance",
    phase: "description",
    title: "Approve the price",
    detail: "Finance approves the event's pricing, declines it, or discusses it with the team in the Chat space.",
    where: "Team → Finance → Event budgets",
  },
  {
    id: "publish",
    lane: "comms",
    phase: "day",
    title: "Post & advertise",
    detail: "Once Comms approved it and Finance approved the price, the description is posted to the event's Chat space by itself. Comms sets up the pretix page and the advertising.",
    where: "Team → Comms · pretix · advertising to-dos",
  },
  {
    id: "esn",
    lane: "board",
    phase: "day",
    title: "Upload to ESN Activities",
    detail: "The executive board puts the month's events on ESN Activities.",
    where: "Team → ESN Activities",
  },
  {
    id: "claim",
    lane: "members",
    phase: "day",
    title: "Find events, fill open slots",
    detail: "Members find events in the Calendar; a helper who drops out leaves an open slot anyone can claim from Home → Help wanted.",
    where: "Calendar · Home → Help wanted",
    mission: "events",
  },
  {
    id: "run",
    lane: "staff",
    phase: "day",
    title: "Run the event",
    detail: "On the day the team runs the attendance list – participants sign in from the QR code, it counts for ESN's funding – and, if it sells ESNcards or drinks, the cash box. At the end the OC signs both off. Keep every paper receipt.",
    where: "Event → Attendance · Cash",
    mission: "teamwork",
  },
  {
    id: "handin",
    lane: "staff",
    phase: "after",
    title: "Hand in",
    detail: "The same evening or the next day: the attendance list signed off, photos in Drive (or “No photos taken”), who was missing, everyone's receipts, and last the OC's report and debrief – for ESN Activities and for the next team that runs it – plus the feedback link for the participants. The Hand-in tab's bar shows what's still open.",
    where: "Event → Hand-in · Feedback",
    mission: "teamwork",
  },
  {
    id: "receipts",
    lane: "finance",
    phase: "after",
    title: "Check receipts & pay out",
    detail: "Finance receives the paper receipts, checks each claim and pays them with the monthly payout: Registered → Paper receipt received → Checked → Paid. It also checks each signed-off cash box.",
    where: "Team → Finance → Claims · Cash boxes",
    mission: "money",
  },
  {
    id: "thanks",
    lane: "members",
    phase: "after",
    title: "Say thank you",
    detail: "After the event MESA may nudge you to thank the team – a specific sugar note to a member or a whole team.",
    where: "Sugar → Thank someone",
    mission: "community",
  },
  {
    id: "overview",
    lane: "board",
    phase: "after",
    title: "Keep the overview",
    detail: "The executive board sees how the month went – members, reliability, attendance – on the shared Team dashboard.",
    where: "Team → Team dashboard",
  },
];

/** Tracks beside the monthly cycle: same event page, description, hand-in – different start. */
export const SIDE_TRACKS: Array<{ title: string; emoji: string; who: string; steps: string[]; where: string; mission?: MissionId }> = [
  {
    title: "Trips & big events",
    emoji: "🚌",
    who: "Events team · Finance",
    steps: [
      "The Events team adds them whenever it plans one – often months ahead, outside the monthly form.",
      "Members say “I'd like to help”; the Events team picks the OCs and helpers.",
      "The budget lists every cost (deposits with their date); Finance approves it in one step.",
      "From there: the same description, Chat space, event day and hand-in.",
    ],
    where: "Volunteer → Trips & big events",
    mission: "events",
  },
  {
    title: "Office hours & Stammtisch",
    emoji: "☕",
    who: "HR · every member",
    steps: [
      "HR plans the semester's internal events: office hours, Stammtisch, talks.",
      "Members put themselves down with Be OC or Help, and can drop out up to 48 h before.",
    ],
    where: "Volunteer → Office hours & Stammtisch",
    mission: "events",
  },
];

export const lane = (id: LaneId) => LANES.find((l) => l.id === id)!;
export const stepsIn = (laneId: LaneId, phaseId: string) => STEPS.filter((s) => s.lane === laneId && s.phase === phaseId);

/**
 * The life of one event, in nine stages – the simple view above the month's
 * swimlanes. Each stage says what happens, which teams take part (LANES),
 * where it lives in MESA and which mission part explains it.
 */
export interface Stage {
  id: string;
  name: string;
  emoji: string;
  what: string;
  teams: LaneId[];
  where: string;
  learn: { mission: MissionId; part: string };
}

export const LIFECYCLE: Stage[] = [
  {
    id: "idea",
    name: "Idea",
    emoji: "💡",
    what: "A member proposes an event and usually becomes its OC. The Events team accepts it, moves it, merges it or says “Not this time”.",
    teams: ["members", "events"],
    where: "Ideas",
    learn: { mission: "events", part: "idea" },
  },
  {
    id: "planning",
    name: "Schedule",
    emoji: "🗓️",
    what: "The Events team builds next month's schedule from the ideas. Trips and big events are planned separately, often months ahead.",
    teams: ["events"],
    where: "Calendar",
    learn: { mission: "events", part: "browse" },
  },
  {
    id: "volunteers",
    name: "Volunteers",
    emoji: "🙋",
    what: "The monthly form asks who wants to be OC or helper. After its deadline the Events team confirms the teams. Places that stay free can be claimed by any member.",
    teams: ["members", "events"],
    where: "Volunteer, and Help wanted on Home",
    learn: { mission: "events", part: "form" },
  },
  {
    id: "preparation",
    name: "Preparation",
    emoji: "📝",
    what: "The team gets its Chat space. The OC writes the description and sets the price. Comms approves the text and Finance the price, then MESA posts it and Comms advertises.",
    teams: ["staff", "comms", "finance"],
    where: "Event page: Playbook and Description",
    learn: { mission: "teamwork", part: "description" },
  },
  {
    id: "day",
    name: "Event day",
    emoji: "🎯",
    what: "Participants sign in from a QR code, which counts towards ESN's funding. If the team sells something, it counts the cash box. The OC signs both off.",
    teams: ["staff"],
    where: "Event page: Attendance and Cash",
    learn: { mission: "teamwork", part: "event-day" },
  },
  {
    id: "handin",
    name: "Hand-in",
    emoji: "📦",
    what: "Photos, receipts and the OC's report. Afterwards the event goes on ESN Activities.",
    teams: ["staff", "comms", "board"],
    where: "Event page: Hand-in",
    learn: { mission: "teamwork", part: "hand-in" },
  },
  {
    id: "playbook",
    name: "Lessons learned",
    emoji: "📘",
    what: "The OC asks participants for feedback and writes down what the next team should know. It shows up in the Playbook when the event runs again.",
    teams: ["staff", "events"],
    where: "Event page: Feedback and Playbook",
    learn: { mission: "teamwork", part: "hand-in" },
  },
  {
    id: "money",
    name: "Money back",
    emoji: "💶",
    what: "Finance checks each paper receipt and pays it back with the monthly payout.",
    teams: ["members", "finance"],
    where: "Expenses",
    learn: { mission: "money", part: "register" },
  },
  {
    id: "thanks",
    name: "Thank you",
    emoji: "💜",
    what: "Someone made it a good evening? Thank them with a sugar note. Then it starts again, with the next idea.",
    teams: ["members"],
    where: "Sugar",
    learn: { mission: "community", part: "sugar" },
  },
];
