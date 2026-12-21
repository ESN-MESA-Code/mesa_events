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
  { what: "Everyone in the room", how: "A charged phone or laptop, signed in to the practice site with their ESN Google account. Wi-Fi for all." },
  { what: "Optional, on paper", how: "The score sheet, and this kit as a backup script. The mission cards are for the read-only version below – on the practice site the room follows the tasks on the slides." },
];

export const ONE_SCREEN = "Only one screen (laptop mirrored to the projector)? Skip the presenter view: show the slides and the app on the one screen, and run from the printed script.";

export const BEFORE_THE_WORKSHOP = [
  "Invite people: “Bring a charged phone and sign in to the practice site before you come” – with its address. Signing in is the step that eats the most time.",
  "Try the demo sign-in once, in a private window on the practice site: Events team, OC (organiser), Finance team. The access code is for presenters only – never on a slide.",
  "Plan teams of 2–4: mix newcomers with someone who has used MESA.",
  "Know where paper receipts are handed in (Quick Reference → To fill in) – the question comes in Mission 04.",
  "Optional: print the score sheet and this kit (the mission cards only for the read-only version).",
];

export const ON_THE_DAY = [
  "A few hours before: on the practice site, Admin → Demo data → Reset demo data. A fresh month with its volunteer form open is ready, and Chloe's Language Café is happening – its attendance list stays open for 24 hours from its start, so don't reset the day before.",
  "Laptop: open the presenter view, press “Open the slides”, move that window to the projector and press F for full screen. The QR code on the first slide leads to the site you present from.",
  "Projector, second window: a private window on the practice site with the demo sign-in, ready for Missions 02–04 and the event day.",
];

export const AFTERWARDS = [
  "Admin → Demo data → Reset demo data, so the next workshop starts fresh.",
  "Send the room's “still unclear” answers with the Feedback button – the best input for MESA and this Academy.",
];

/** If the practice site is down. */
export const FALLBACK =
  "Practice site down? Run it on the live MESA, read-only: the room does the mission cards' read-only actions, and instead of playing a team you show that mission's screenshots in the Academy. Nobody submits anything real – no form, no receipt, no attendance sign-in.";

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
    scenario: "On the weekend trip, a helper wants to buy museum tickets for the group. What first?",
    answer: "Ask the Treasurer for pre-approval before buying – further expenses on weekend trips need it; helpers then get 50 %.",
  },
];

export const SCORING: Array<{ what: string; points: string; how: string }> = [
  { what: "Mission completed", points: "3 per mission", how: "The slide's tasks done (in the read-only version: the card's actions ticked); the facilitator initials it." },
  { what: "Understanding", points: "2 per answer", how: "The facilitator asks the team one question after a mission (from the Academy's knowledge checks). Anyone in the team may answer – but not the driver." },
  { what: "Helping hand", points: "2 each, up to 4", how: "The team helped another team (not by giving away a surprise answer)." },
  { what: "Discovery", points: "2 each, up to 6", how: "A useful feature not on any card – show it to the facilitator (e.g. Get inspired, Calendar subscribe, Mine filter)." },
  { what: "Teamwork", points: "3", how: "Every team member drove the device at least once." },
  { what: "Surprise challenge", points: "2 each", how: "Answered with where to click in MESA, not just in words." },
];

export const RUNNING_LATE = [
  "Skip the surprise challenges.",
  "Mission 01: only the three places news reaches you.",
  "Event day: you click through the cash box and the hand-in while you explain; the room only signs in and gives feedback.",
  "Mission 05: the sugar note only – ideas are in the Academy.",
];
