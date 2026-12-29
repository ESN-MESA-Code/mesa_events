// Operation MESA, the 40-minute workshop: what the facilitator prepares and
// prints (the Workshop kit). The script itself – stages, notes, the teams the
// facilitator plays – is lib/academy/presentation.ts, the same one the presenter
// view runs from, so the kit and the projector never disagree.
import { TOTAL_MINUTES } from "./presentation";

export const WORKSHOP_MINUTES = TOTAL_MINUTES;

/** One laptop and one projector – no more. */
export const EQUIPMENT: Array<{ what: string; how: string }> = [
  { what: "Your laptop", how: "The presenter view: your notes, the clock, Next. Only you see it." },
  {
    what: "One projector, as an extended screen (not mirrored)",
    how: "Two windows on it, each in full screen: the slides, and a private window with the demo sign-in. Slides most of the time; when a stage says “You play …”, bring the private window to the front (Alt+Tab, on a Mac Cmd+Tab) and click through MESA there. Then back to the slides.",
  },
  { what: "Everyone in the room", how: "A charged phone or laptop, on the practice site with a practice account of their own (access code → Get my practice account). No Google account needed. Wi-Fi for all." },
  { what: "Optional, on paper", how: "This kit as a backup script. The mission cards are for the read-only version below – on the practice site the room follows the tasks on the slides." },
];

export const ONE_SCREEN = "Only one screen (laptop mirrored to the projector)? Skip the presenter view: show the slides and the app on the one screen, and run from the printed script.";

export const BEFORE_THE_WORKSHOP = [
  "Invite people: “Bring a charged phone.” Nothing to install or sign up for: everyone gets a practice account at the start, with the access code you say in the room.",
  "Try the demo sign-in once, in a private window on the practice site: Events team, OC (organiser), Finance team. Then press “Get my practice account” once yourself, to see what the room will see. The access code opens the shared roles too: say it in the room, don't put it on a slide, and change it afterwards.",
  "More than 60 people? That is the most practice accounts at a time – the rest watch with a neighbour.",
  "No teams: everyone works on their own phone. Whoever is stuck raises a hand, or opens the mission in MESA Academy (what it's about, with pictures). With 30–40 people, a second person walking around helps – anyone who has done the Academy beforehand.",
  "Paper receipts are handed in at the ESN MESA office (also in the Quick Reference) – the question comes in Mission 04.",
  "Optional: print this kit (the mission cards only for the read-only version).",
];

export const ON_THE_DAY = [
  "A few hours before: on the practice site, Admin → Demo data → Reset demo data. A fresh month with its volunteer form open is ready, and Chloe's Language Café is happening – its attendance list stays open for 24 hours from its start, so don't reset the day before. The reset also removes the practice accounts of earlier workshops.",
  "Laptop: open the presenter view, press “Open the slides”, move that window to the projector and press F for full screen. The QR code on the first slide leads to the practice accounts, if you present from the practice site.",
  "Projector, second window: a private window on the practice site with the demo sign-in, ready for Missions 02–04 and the event day.",
];

export const AFTERWARDS = [
  "Admin → Demo data → Reset demo data, so the next workshop starts fresh and the practice accounts are gone.",
  "Change the access code (STAGING_ACCESS_CODE, IT) – the room knows it now.",
  "Send the room's “still unclear” answers with the Feedback button – the best input for MESA and this Academy.",
];

/** If the practice site is down. */
export const FALLBACK =
  "Practice site down? Run it on the live MESA, read-only: the room goes through the mission cards, which only look at things, and instead of playing a team you show that mission's screenshots in the Academy. Nobody submits anything real – no form, no receipt, no attendance sign-in.";

export const SURPRISE_CHALLENGES: Array<{ title: string; scenario: string; answer: string }> = [
  {
    title: "One helper short",
    scenario: "The Board Game Night on Monday just lost a helper. Where would a member see it, and what happens when someone claims the slot?",
    answer: "Home → Help wanted and the Calendar show the open slot. Claim a helper slot → confirm → the OC is told and the new helper is added to the Chat space.",
  },
  {
    title: "The forgotten receipt",
    scenario: "Your teammate registered a receipt three weeks ago and hasn't been paid. Their Expenses page says “Hand the paper receipt to Finance”. What do you tell them?",
    answer: "It's their turn: Finance can't check the claim without the paper receipt. Hand it in; then it moves to Paper receipt received → Checked → Paid with the next monthly payout.",
  },
  {
    title: "A better MESA",
    scenario: "Someone says: “I wish the calendar showed events on a map.” Where should that go?",
    answer: "Feedback button in the header (Idea or wish) – it reaches IT. Ideas is for event proposals.",
  },
  {
    title: "Who's doing what?",
    scenario: "Your event is on Saturday. How do you check, without asking anyone, whether the description is published and the attendance list is ready?",
    answer: "The event's Overview → Status: Before (description, pricing), On the day (attendance list, cash box), After (photos, report, receipts).",
  },
  {
    title: "Plans change",
    scenario: "You're helping on Thursday and just got a work shift. What do you do – and what do you NOT write?",
    answer: "Drop out on the event page (next to your name), as early as possible; help find a replacement in the Chat space. No health details – “can't make it” is enough.",
  },
  {
    title: "Thank a team",
    scenario: "The Events team pulled off a great month. Can you thank all of them at once?",
    answer: "Yes: Sugar → Thank someone → To: the team. Public or private, signed or anonymous.",
  },
  {
    title: "Trip money",
    scenario: "On the weekend trip, a helper wants to buy museum tickets for the group. They aren't in the trip's budget. What first?",
    answer: "Ask Finance before buying. Only what the approved budget covers can be bought without asking.",
  },
];

/**
 * No points and no score sheet: with 30–40 people, a facilitator
 * who also presents and plays three teams can't keep score. The game is in the
 * Academy (a badge per mission, counted by itself);
 * the workshop thanks the helpers with a shout-out in the debrief (docs/academy/README.md).
 */
export const NO_SCORING = "No points, no score sheet – nobody has to keep count, and nobody races. The game is the work itself: real buttons, a real event day. In the debrief, a shout-out: who helped you today? (The badges are in the self-guided Academy, for afterwards.)";

export const RUNNING_LATE = [
  "Skip the surprise challenges.",
  "Mission 01: only the two places news reaches you.",
  "Event day: you click through the cash box and the hand-in while you explain; the room only signs in and gives feedback.",
  "Mission 02: skip the idea – you show the Ideas page while the room fills in the form.",
  "Mission 03: open the Description tab together instead of writing in it.",
];
