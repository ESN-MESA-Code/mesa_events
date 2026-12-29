// The Quick Reference's first page (/academy/guide): what a member wants to
// do, and where. **bold** as in missions.ts: a label exactly as the app shows
// it (tests/unit/academyContent.test.ts). Its second page is yourEvent.ts, the
// third the reimbursement rules in force.

export interface Lookup {
  want: string;
  where: string;
  href?: string;
  /** A word more, after the link. */
  note?: string;
}

export const LOOKUP: Array<{ title: string; rows: Lookup[] }> = [
  {
    title: "Every day",
    rows: [
      { want: "See what needs me", where: "Home, **Your priorities**", href: "/" },
      { want: "See what's on", where: "**Calendar**", href: "/calendar" },
      { want: "Find an event I'm helping at", where: "**My events**", href: "/me" },
      { want: "Get MESA's news", where: "Google Chat", note: "Keep its notifications on." },
    ],
  },
  {
    title: "Take part",
    rows: [
      { want: "Help at next month's events", where: "**Volunteer**", href: "/volunteer", note: "You submit the form once." },
      { want: "Help at short notice", where: "Home, **Help wanted**", href: "/" },
      { want: "Take an office hour or Stammtisch", where: "Volunteer, **Office hours & Stammtisch**", href: "/volunteer/duties" },
      { want: "Join a trip or big event", where: "Volunteer, **Trips & big events**", href: "/volunteer/big" },
      { want: "Suggest an event", where: "Ideas, **Propose an idea**", href: "/ideas", note: "By default you become its OC." },
      { want: "Cancel my place", where: "The event's page, **Drop out**", note: "As early as you can." },
    ],
  },
  {
    title: "Say thanks, say what's wrong",
    rows: [
      { want: "Thank someone", where: "**Sugar**", href: "/sugar/new" },
      { want: "Report a problem with the app", where: "**Feedback**, at the top of every page" },
    ],
  },
];
