// "Choose your path": what comes after the five missions, per role. Each path
// supplements a role briefing by the team – it does not replace it.
//
// A path never repeats a mission (round 2026-12-21): what a mission already
// explains is a `recap` link to that part, and the path keeps only what the
// role adds on top – so there is one place to change each fact.
import { hasRole, type AppRole } from "@/lib/roles";
import type { MissionId, ShotKey, StudioId } from "./types";

export interface PathTopic {
  title: string;
  steps: string[];
  /** A hands-on exercise; mode as in the missions. */
  practice?: { mode: "explore" | "real" | "studio"; text: string; studio?: StudioId; href?: string };
  /** The mission parts that explain the basics of this topic: linked, not repeated. */
  recap?: Array<{ mission: MissionId; part: string }>;
}

export interface LearningPath {
  id: string;
  title: string;
  emoji: string;
  /** Who it is for. */
  forWho: string;
  /** Recommended for viewers with one of these roles (empty: every member). */
  roles: AppRole[];
  /** Where the role's work starts in MESA. */
  start?: { href: string; label: string };
  intro: string;
  shot?: ShotKey;
  topics: PathTopic[];
  /** What this path does not cover – ask the team. */
  briefing: string;
}

export const PATHS: LearningPath[] = [
  {
    id: "helper",
    title: "Helper & volunteer",
    emoji: "🙌",
    forWho: "Every member who helps at events, office hours and Stammtisch.",
    roles: [],
    start: { href: "/volunteer", label: "Volunteer" },
    intro: "You've learned how to join a team. This path is about being a great helper: before, on and after the day.",
    topics: [
      {
        title: "Before the event",
        steps: [
          "Read the event's **Description** tab: it's what participants read, so you can answer their questions.",
          "Check the **meeting point** and time on the event page and in the Chat space – it can differ from the venue (a hike meets at the station).",
          "Say hi in the event's **Chat space** and ask the OC what they need from you.",
        ],
        practice: { mode: "explore", text: "Open your next event (or any on the Calendar) and find its meeting point and what to bring.", href: "/me" },
      },
      {
        title: "On the day",
        steps: [
          "While the event runs, Home shows it as **Happening now**, with **Open attendance (QR code)** one tap away.",
          "Your job at check-in: help people sign in as they arrive, so the OC's list – and the headcount for ESN's funding – is complete.",
          "Paid for something? Keep the **paper receipt** – without it, nothing is paid back.",
        ],
        recap: [{ mission: "teamwork", part: "event-day" }],
      },
      {
        title: "After the event",
        steps: [
          "Your part of the hand-in: your own receipts, and the photos you took – into the event's Drive folder, whose link MESA posts in the Chat space.",
          "MESA may remind you in Chat the next day to thank the team – a specific **Sugar** note goes a long way.",
        ],
        practice: { mode: "studio", studio: "receipt", text: "You helped at a day trip and spent €11 on lunch. What does MESA pay back? Try it in the receipt studio." },
        recap: [
          { mission: "teamwork", part: "hand-in" },
          { mission: "money", part: "register" },
        ],
      },
      {
        title: "Keeping your word",
        steps: [
          "Newbies: Home shows how far you are on your way to membership this semester.",
        ],
        recap: [{ mission: "teamwork", part: "drop-out" }],
      },
    ],
    briefing: "Ask your first event's OC what helpers usually do at that kind of event.",
  },
  {
    id: "organizer",
    title: "Organizer (OC)",
    emoji: "🎯",
    forWho: "Members who run an event as OC or co-OC.",
    roles: [],
    start: { href: "/me", label: "My events" },
    intro: "As OC you own an event from its description to its hand-in. MESA shows every step on the event's Overview under Status – this path walks you through them.",
    shot: "event-oc",
    topics: [
      {
        title: "Before you start: the Playbook",
        steps: [
          "As OC you start the run from it: **Take over the lists**, then tick prep work and materials as you go – each prep step gets a date from your event's day.",
          "**Workspace in Drive**: the last run's material (routes, maps, rules) can be copied into your event's folder with one click.",
        ],
        practice: { mode: "explore", text: "Open your next event's Playbook tab: what did the last run leave for you?", href: "/me" },
        recap: [{ mission: "teamwork", part: "playbook" }],
      },
      {
        title: "Write the description",
        steps: [
          "Event → **Description**. Start from a previous event or an empty description; it **saves as you type**.",
          "Stages: **Basics**, **Introduction**, **Programme**, **Details**, **ESN Activities**, **Pricing**. The **Preview** shows the post as it will appear in the Chat space; the whole text must stay under 4,096 characters.",
          "There's one description deadline per month for every event – Home and My events show it.",
          "**Submit for Comms review**. Comms approves or asks for changes with a comment; you'll see their answer on the same page.",
          "Approved descriptions are posted to the event's Chat space (@all) by themselves – once Finance has approved the pricing.",
        ],
        practice: { mode: "studio", studio: "description", text: "Write a description in the description studio – it uses MESA's own template and checks." },
      },
      {
        title: "Pricing and budget",
        steps: [
          "**Set the pricing** (Description → Pricing): the prices, and the event's costs and return. Finance approves every event's pricing before the description is published – or declines or discusses it in the event's Chat space.",
          "Selling ESNcards or drinks on the day? The cash box is yours to start and to sign off at the end; Finance checks it.",
        ],
      },
      {
        title: "On the day",
        steps: [
          "A risky event (a hike)? Write a **Risk notice** in the description (Details) – participants agree to it when they sign in.",
          "Signing off is yours: the attendance list with the headcount (**Finish & sign off**), and the cash box.",
        ],
        recap: [{ mission: "teamwork", part: "event-day" }],
      },
      {
        title: "After the event: hand-in, report, debrief",
        steps: [
          "**Report & debrief**, the last step, is yours: **What went well?** in 1–2 sentences – it is shown publicly on ESN Activities; the participants come from the attendance list. Then, for the next team: run it again? what should they do differently?",
          "**Feedback** tab: post the message the day after. Participants' thank-yous wait for your OK before they go on a board.",
          "Participants' comments can be added to it one by one. The next team reads it on the Playbook; fix the prep list and materials there and **Save the lists**.",
        ],
        practice: { mode: "explore", text: "Open one of your events' Overview and read Status: what's left before, on the day and after?", href: "/me" },
        recap: [
          { mission: "teamwork", part: "hand-in" },
          { mission: "teamwork", part: "playbook" },
        ],
      },
      {
        title: "When things go wrong",
        steps: [
          "Short of people? The event page says so; you decide whether it **runs** with the team it has or is **cancelled**.",
          "Venue cancelled on you? **Ask to cancel** – the Events team is told in Chat and decides.",
          "A helper dropped out? Look for a replacement in the Chat space; anyone can claim the open slot.",
        ],
        recap: [{ mission: "teamwork", part: "drop-out" }],
      },
    ],
    briefing: "Your first time as OC: ask the Events team for a co-OC who has done it before.",
  },
  {
    id: "events",
    title: "Events team",
    emoji: "🗓️",
    forWho: "The Events team, which plans each month.",
    roles: ["events"],
    start: { href: "/team/events", label: "Team → Events" },
    intro: "The Events team turns ideas into a month: schedule, volunteer form, roster, Chat spaces. Your page takes one month at a time.",
    topics: [
      {
        title: "A month, step by step",
        steps: [
          "**Ideas → schedule**: accept, move, merge or reject ideas; set each event's type.",
          "**Volunteer form**: opens and closes by itself on the configured days; you can clear a member's response so they can answer again.",
          "**Roster**: MESA allocates after the deadline (OCs first, everyone one event before anyone gets two). Adjust by drag and drop, then **confirm** – the Chat spaces are created then.",
          "**Descriptions** and **hand-in** for the whole month at a glance; trips and big events are staffed by hand.",
          "An event that ran before under another name? Give it its **format** (Description → Basics), so its **Playbook** shows the earlier runs' notes. You can write in every event's Playbook.",
        ],
        practice: { mode: "explore", text: "Open Team → Events and follow one month's steps.", href: "/team/events" },
      },
    ],
    briefing: "Ask the Events lead to walk you through a real month before you confirm your first roster.",
  },
  {
    id: "comms",
    title: "Comms team",
    emoji: "📣",
    forWho: "The Comms team, which reviews and advertises events.",
    roles: ["comms"],
    start: { href: "/team/comms", label: "Team → Comms" },
    intro: "Every event of the month by stage – from To write and In review to pretix, advertising and the report.",
    shot: "comms",
    topics: [
      {
        title: "Your page",
        steps: [
          "**Events by stage**: Needs Comms, To write, In review, pretix to set up.",
          "Review a description: **Approve** or request changes with a comment. Approving publishes it to the Chat space.",
          "**pretix pages**, **Advertising to-dos**, and **ESN Activities** (the executive board uploads there).",
        ],
        practice: { mode: "studio", studio: "description", text: "Review a weak description in the description studio: which checks fail, and what comment would you write?" },
      },
    ],
    briefing: "Ask Comms for the house style and the advertising schedule.",
  },
  {
    id: "finance",
    title: "Finance",
    emoji: "💶",
    forWho: "Finance – one person with the final say on money, who also owns the reimbursement rules.",
    roles: ["finance"],
    start: { href: "/team/finance", label: "Team → Finance" },
    intro: "Finance works from a to-do list: event budgets, claims whose paper receipt is in, cash boxes.",
    shot: "finance-todo",
    topics: [
      {
        title: "Your page",
        steps: [
          "**To do**: budgets to review (approve, decline or discuss), claims to check, cash boxes to check.",
          "Mark paper receipts as received, check claims (confirm or override the suggested amount), and pay them in monthly **payout batches**.",
          "**Rules** and **pre-approvals** are Finance's: new versions of the reimbursement rules, and weekend trips' further expenses nobody planned for.",
          "Every event's budget – big ones too – is yours alone to approve, decline or discuss, in one step. What you approve is what the team may spend: a trip's lines for social activities or museums are paid out against receipts without a separate request.",
        ],
        practice: { mode: "explore", text: "Open Team → Finance → Rules and compare them with the receipt studio.", href: "/team/finance/policies" },
      },
    ],
    briefing: "Ask your predecessor in Finance how payouts are run in practice.",
  },
  {
    id: "internal",
    title: "HR & internal events",
    emoji: "🧩",
    forWho: "HR, and the Board, who plan the semester's internal events.",
    roles: ["hr", "board"],
    start: { href: "/team/internal", label: "Team → HR" },
    intro: "Stammtisch, Tuesday Talks, board meetings, office hours and internal events – planned for the whole semester.",
    topics: [
      {
        title: "Your page",
        steps: [
          "**Calendar**: add dates (right-click or double-click a day), drag to move, **Repeat dates**.",
          "**Duty roster**: who is OC and helper; members sign up themselves under Volunteer.",
          "**Room bookings** that OCs ask for; the **Sugar queue** with reported notes (with the Board).",
        ],
        practice: { mode: "explore", text: "Open Team → HR and find the dates without an OC.", href: "/team/internal" },
      },
    ],
    briefing: "Ask your predecessor for the semester plan and the room-booking contacts.",
  },
  {
    id: "board",
    title: "Board & executive board",
    emoji: "🧭",
    forWho: "The Board and every position on the executive board.",
    roles: ["executive", "board"],
    start: { href: "/team/shared", label: "Team → Team dashboard" },
    intro: "The executive board shares one Team dashboard; the Board sees every team page, read-only where it's another team's job.",
    topics: [
      {
        title: "Your pages",
        steps: [
          "**Team dashboard**: Members (and newbies on their way to membership), Reliability, Attendance numbers for funding.",
          "**ESN Activities**: upload the month's events.",
          "Board: every team's page and queue, and the **Sugar queue** for reported notes.",
        ],
      },
    ],
    briefing: "Ask the President which numbers the board reviews and when.",
  },
  {
    id: "admin",
    title: "IT (Admin)",
    emoji: "🛠️",
    forWho: "IT, who keep MESA running.",
    roles: ["admin"],
    start: { href: "/admin", label: "Team → Admin" },
    intro: "Role mapping, settings, background jobs, backups – and the members' feedback about the app.",
    topics: [
      {
        title: "Your page",
        steps: [
          "**Feedback on the app** from the header button – with name, position and page.",
          "**Role groups**: which Google group gives which role; **Sync roles now**.",
          "**Background jobs** (Chat, Drive) with retries, and **Backups**.",
          "You can read the Events, Comms, Finance and HR pages, as the Board can – without the Board's decisions, and without anyone's bank details.",
        ],
      },
    ],
    briefing: "The README in the code repository is the technical handbook.",
  },
];

/** Paths for these roles: every member's two, then their teams'. */
export function recommendedPaths(roles: readonly AppRole[]): LearningPath[] {
  // MESA's own rule: every position counts as executive board.
  return PATHS.filter((p) => !p.roles.length || p.roles.some((r) => hasRole(roles, r)));
}
