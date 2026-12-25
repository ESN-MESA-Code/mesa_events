// "Your first 30 days at MESA": an optional journey after the missions, from
// the first login to the first idea. Not a requirement and no deadlines – the
// weeks are a suggestion. Ticks are kept in this browser with the Academy's
// progress ("first30:<id>"); a step tied to a mission ticks itself with its badge.
//
// Every step is something MESA really offers (see the missions it links to);
// how to join a team is only the board's to say: lib/academy/config.ts, getInvolved.
import type { MissionId } from "./types";

export interface JourneyStep {
  id: string;
  text: string;
  /** A short note under it. */
  note?: string;
  /** Where to do it: in MESA, or in the Academy. */
  href?: string;
  /** Done when this mission's badge is earned. */
  mission?: MissionId;
}

export interface JourneyStage {
  id: string;
  when: string;
  title: string;
  goal: string;
  steps: JourneyStep[];
}

export const FIRST_30: JourneyStage[] = [
  {
    id: "day-1",
    when: "Day 1",
    title: "Find your feet",
    goal: "Know where to start, how MESA reaches you, and who you are in it.",
    steps: [
      { id: "basecamp", text: "Complete Mission 01: Your Basecamp", href: "/academy/basecamp", mission: "basecamp" },
      { id: "big-picture", text: "Read the big picture: how one event goes from idea to payout, and which team does what", href: "/academy/big-picture" },
      { id: "profile", text: "Behind your initials (top right): check your roles – then Profile & visibility", href: "/profile" },
    ],
  },
  {
    id: "week-1",
    when: "Week 1",
    title: "Find what's on",
    goal: "See what ESN MESA does, and put your name down for something.",
    steps: [
      { id: "calendar", text: "Open the Calendar and filter to ESN events", href: "/calendar" },
      { id: "subscribe", text: "Optional: get your events into your own calendar – the Calendar page shows how", href: "/calendar" },
      {
        id: "sign-up",
        text: "Sign up for something: claim an open slot (Home → Help wanted), take an office hour or Stammtisch duty, or answer the volunteer form when it's open",
        note: "Going as a participant instead? Tickets aren't sold in MESA – Comms sets up each event's pretix page and advertises it.",
        href: "/volunteer",
      },
      { id: "explorer", text: "Complete Mission 02: From Idea to Team", href: "/academy/events", mission: "events" },
    ],
  },
  {
    id: "week-2",
    when: "Week 2",
    title: "Meet your team",
    goal: "Know who you work with, where you talk, and who does what.",
    steps: [
      { id: "my-events", text: "On My events, open your next event and find its OC under Team", href: "/me" },
      { id: "chat", text: "Open the event's Chat space and say hi", note: "MESA adds you to it when you join the team – there's nothing to request.", href: "/me" },
      { id: "teammate", text: "Complete Mission 03: Teamwork Makes MESA Work – the team, the description, the event day, the hand-in", href: "/academy/teamwork", mission: "teamwork" },
    ],
  },
  {
    id: "week-3",
    when: "Week 3",
    title: "Be there",
    goal: "Help at an event and see how volunteers make it happen.",
    steps: [
      { id: "help", text: "Help at an event – on the day, the team checks people in with the attendance QR code", href: "/me" },
      { id: "helper-path", text: "Read the Helper path: before, on and after the day", href: "/academy/paths/helper" },
      { id: "money", text: "Paid for something? Register the receipt and hand in the paper receipt (Mission 04)", href: "/academy/money", mission: "money" },
    ],
  },
  {
    id: "week-4",
    when: "Week 4",
    title: "Make it yours",
    goal: "Give something back – an idea, a thank-you, and your next step in ESN MESA.",
    steps: [
      { id: "idea", text: "Share an idea for an event", href: "/ideas" },
      { id: "thank", text: "Thank someone with a sugar note – to a person or a whole team", href: "/sugar/new" },
      { id: "community", text: "Complete Mission 05: Make MESA Better", href: "/academy/community", mission: "community" },
      { id: "involved", text: "Look at what's next for you: Choose your path – as OC of an event, or on a team", href: "/academy/paths" },
    ],
  },
];

export const first30Key = (id: string) => `first30:${id}`;
