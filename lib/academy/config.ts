// What only the ESN MESA team can fill in. Every value that is null is shown
// as a marked "To fill in" box (in the Academy, the guide and the workshop
// kit) – never as if it were real. Fill them in here; nothing else changes.

export interface HelpContact {
  topic: string;
  /** Who to ask. null = not filled in yet. */
  who: string | null;
  /** How to reach them (a Chat space, an e-mail address, office hours). */
  how: string | null;
}

export const ACADEMY_CONFIG = {
  /**
   * Where members hand in paper receipts (Belege), e.g. "the Finance box in the
   * ESN office" or "at office hours". null until the Finance team says.
   */
  receiptDropOff: null as string | null,
  /** Who to ask, per topic. The verified in-app routes are in HELP_IN_APP. */
  contacts: [
    { topic: "Sign-in problems, bugs, wishes for the app", who: "IT", how: null },
    { topic: "Volunteer form and roster", who: "Events team", how: null },
    { topic: "Money and paper receipts", who: "Finance", how: null },
    { topic: "Office hours, Stammtisch, internal events", who: "HR", how: null },
  ] as HelpContact[],
  /** A general help space or e-mail for MESA questions, if the team wants one. */
  generalHelp: null as string | null,
  /**
   * How a member gets more involved beyond helping – joining the Events,
   * Comms, Finance or HR team, or a board role: who to talk to, when. Shown
   * in "Your first 30 days" (lib/academy/first30.ts). null until the board says.
   */
  getInvolved: null as string | null,
};

/** Help that exists in the app itself (verified). */
export const HELP_IN_APP = [
  { what: "Something in the app is broken or confusing", where: "Feedback button in the header → goes to IT" },
  { what: "A question about one event", where: "The event's Chat space (event page → Open the event's Chat space)" },
  { what: "Unsure where a claim stands", where: "Expenses → the step line under each claim" },
  { what: "Forgot what a word means", where: "MESA Academy → Glossary" },
];
