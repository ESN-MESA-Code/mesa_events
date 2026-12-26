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
   * ESN office" or "at office hours".
   */
  receiptDropOff: "bring it to the ESN MESA office" as string | null,
  /** Who to ask, per topic. The verified in-app routes are in HELP_IN_APP. */
  contacts: [
    { topic: "Sign-in problems, bugs, wishes for the app", who: "IT", how: "it@esnmesa.org" },
    { topic: "Volunteer form and roster", who: "Events team", how: "event@esnmesa.org" },
    { topic: "Money and paper receipts", who: "Finance", how: "finance@esnmesa.org" },
    { topic: "Office hours, Stammtisch, internal events", who: "HR", how: "hr@esnmesa.org" },
  ] as HelpContact[],
  /** A general help space or e-mail for MESA questions, if the team wants one. */
  generalHelp: null as string | null,
  /**
   * How a member gets more involved beyond helping – joining the Events,
   * Comms, Finance or HR team, or a board role. Shown in "Your first 30 days"
   * (lib/academy/first30.ts).
   */
  getInvolved: "These positions are elected: you can stand for one at the elections, but you can't join a team by yourself." as string | null,
};

/** Help that exists in the app itself (verified). */
export const HELP_IN_APP = [
  { what: "Something in the app is broken or confusing", where: "Feedback button in the header → goes to IT" },
  { what: "A question about one event", where: "The event's Chat space (event page → Open the event's Chat space)" },
  { what: "Unsure where a claim stands", where: "Expenses → the step line under each claim" },
  { what: "Forgot what a word means", where: "MESA Academy → Glossary" },
];
