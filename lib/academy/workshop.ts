// Operation MESA: the 40-minute facilitated workshop on the same five missions.
import type { MissionId } from "./types";

export interface Segment {
  id: string;
  title: string;
  minutes: number;
  mission?: MissionId;
  /** What the facilitator says – short lines, not a speech. */
  say: string[];
  /** What the teams do. */
  doNow?: string[];
  /** If a team is stuck. */
  hints?: string[];
  /** Into the next segment. */
  transition?: string;
}

export const WORKSHOP_MINUTES = 40;

/**
 * The recommended way (lib/academy/presentation.ts): the room practises on the
 * staging site with their own accounts; the facilitator plays the Events team
 * and Finance there through the demo sign-in and projects presentation mode.
 */
export const PRACTICE_SETUP = [
  "On the day, a few hours before: on the practice site, Admin → Demo data → Reset demo data. A fresh month with its volunteer form open is ready, and Chloe's Language Café is happening – its attendance list stays open for 24 hours from its start, so don't reset the day before.",
  "Try it once: sign in on the practice site with your own Google account, then in a private window use the demo sign-in as Events team, OC (organiser) and Finance team. The access code is for presenters only – never on a slide.",
  "On the day: open the presenter view on the practice site (Academy → Workshop kit → Presenter view), press “Open the slides” and move that window to the projector. The QR code on the first slide leads to the site you present from.",
  "Keep the private window with the demo sign-in at hand: in Missions 02–04 you show the Events team's, the OC's and Finance's screens. For the event day you're Chloe, the OC: the room signs in to her Language Café's attendance list and gives it feedback.",
  "Afterwards: Reset demo data again, so the next workshop starts fresh.",
];

export const BEFORE_THE_WORKSHOP = [
  "Invite people with: “Bring a charged phone or laptop and sign in to MESA before you come.” Signing in is the step that eats the most time.",
  "Open MESA Academy → Workshop kit on the screen, and Mission cards on your phone.",
  "Print the mission cards (one set per team) and the scoring sheet – or let teams open /academy/cards on a phone.",
  "Prepare small teams of 2–4: mix newcomers with someone who has used MESA. Every team needs at least one device; laptops help for Mission 04.",
  "Decide where paper receipts are handed in (Quick Reference → To fill in) so you can answer the question when it comes.",
];

export const SEGMENTS: Segment[] = [
  {
    id: "briefing",
    title: "Mission briefing",
    minutes: 3,
    say: [
      "Welcome to Operation MESA! In 40 minutes you'll know your way around MESA – the app we use for every event, volunteer slot and euro.",
      "Five missions, one card each. Work as a team: one person drives, everyone reads along. Swap the driver every mission.",
      "Points are for finding things, understanding them and helping other teams – not for being first.",
      "Rule one: nothing we do today changes real data. When a card says “open the dialog”, you press Cancel.",
    ],
    doNow: ["Form teams of 2–4 and pick a team name.", "Everyone signed in? Help your neighbour if not."],
    hints: ["Can't sign in: use the @esnmesa.org Google account, not a private one. Still stuck: pair them up and note it for IT."],
    transition: "Before the app: one month of events on one picture.",
  },
  {
    id: "flow",
    title: "The big picture",
    minutes: 4,
    say: [
      "How does a month of events work here? Six teams, six phases: ideas, the volunteer form, the roster, descriptions and prices, publish and run, hand-in and payout.",
      "Each box is a place in MESA – the five missions take you there.",
    ],
    doNow: ["Academy → Big picture: find your row (🙋 Every member).", "Which team approves an event's price?"],
    hints: ["Finance (or the Board) approves the budget; the post waits for it."],
    transition: "Everyone on Home? Then Mission 01 is already on your screen.",
  },
  {
    id: "m1",
    title: "Mission 01 – Your Basecamp",
    minutes: 4,
    mission: "basecamp",
    say: ["Home answers one question: what's next for me?", "Find your three figures and your next deadline. And: where does MESA's news reach you? There's no inbox – so where?"],
    doNow: ["Card 01, actions 1–4."],
    hints: ["The three places: Your priorities on Home, the badges in the navigation, Google Chat.", "Phone users: the bottom bar, then Menu."],
    transition: "Ask one team: “Where would you hear that your event's meeting point moved?” (The Chat space.)",
  },
  {
    id: "m2",
    title: "Mission 02 – Event Explorer",
    minutes: 6,
    mission: "events",
    say: ["Every event is run by members like you. Find one you like and read its page like a detective: when, where, how much, who.", "Then find the three ways to volunteer."],
    doNow: ["Card 02, actions 1–4.", "At action 4: open the Claim dialog, read it, press Cancel."],
    hints: ["The three ways: the monthly form, office hours & Stammtisch, trips & big events – the three tabs under Volunteer.", "No open slots right now? Use the screenshot in Academy → Mission 02."],
    transition: "Quick poll: who found an event they'd actually go to? Keep it in mind – Mission 05 needs an idea.",
  },
  {
    id: "m3",
    title: "Mission 03 – Teamwork Makes MESA Work",
    minutes: 4,
    mission: "teamwork",
    say: ["Each event has a team: OC, helpers and a Chat space. The Overview's Status shows the team what's done.", "Find where you'd drop out – and why the reason should be short."],
    doNow: ["Card 03, actions 1–4. Don't press Drop out."],
    hints: ["No events of your own? Open any event from the Calendar and read Team and Status.", "Chat space missing: it's created when the month's roster is confirmed."],
    transition: "Surprise challenge time (pick one from the list) – or straight to the money.",
  },
  {
    id: "day",
    title: "Mission 03, part 2 – The event day and the hand-in",
    minutes: 8,
    mission: "teamwork",
    say: [
      "On the day, the team runs the attendance list – it counts for ESN's funding – and, if it sells something, the cash box. After the event comes the hand-in.",
      "Open one of your events (or the screenshots in Academy → Mission 03): the Attendance, Cash and Hand-in tabs.",
    ],
    doNow: ["Card 03, actions 3–4.", "Name the four steps of the cash box and the steps of the hand-in."],
    hints: [
      "Cash box: count at the start → running → count at the end → the OC signs off → Finance checks.",
      "Hand-in: attendance list signed off, photos (or “No photos taken”), the event report, receipts.",
      "On the live MESA nobody starts a cash box or signs off a list for practice – on the practice site you do it for real.",
    ],
    transition: "And the money that's left after an event? Mission 04.",
  },
  {
    id: "m4",
    title: "Mission 04 – Follow the Money",
    minutes: 4,
    mission: "money",
    say: ["You paid €14.50 for a bouldering ticket as a helper. How much do you get back – and what do you have to do for it?", "Use the receipt studio in the Academy: it uses MESA's real rules. Nothing is saved."],
    doNow: ["Card 04, actions 1–4.", "Open Academy → Mission 04 → the receipt studio."],
    hints: ["€7.25: helpers get 50 % of a ticket at a standard event, up to €8.", "The four steps: Registered → Paper receipt received → Checked → Paid.", "No photo uploads: the paper receipt goes to Finance."],
    transition: "Last mission – the nice one.",
  },
  {
    id: "m5",
    title: "Mission 05 – Make MESA Better",
    minutes: 4,
    mission: "community",
    say: ["Two ways to make MESA better: thank people, and bring ideas.", "Write one sugar note for someone in this room – specific, not “thanks for everything”. Sending is up to you."],
    doNow: ["Card 05, actions 1–4."],
    hints: ["App wishes → Feedback button in the header. Event ideas → Ideas.", "Good pitch: what it is, why internationals would love it, rough costs."],
  },
  {
    id: "debrief",
    title: "Debrief and wrap-up",
    minutes: 3,
    say: [
      "Count your points – then let's hear from you, one answer per team.",
      "Missed something? Everything is in MESA Academy, at your own pace – and the Quick Reference is yours to keep.",
      "One last thing: anything that confused you today, send it with the Feedback button. That's how MESA gets better.",
    ],
    doNow: ["Teams count points.", "One answer per team to each debrief question."],
  },
];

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
  { what: "Mission completed", points: "3 per mission", how: "All actions on the card ticked; the facilitator stamps or initials it." },
  { what: "Understanding", points: "2 per answer", how: "The facilitator asks the team one question after a mission (from the Academy's knowledge checks). Anyone in the team may answer – but not the driver." },
  { what: "Helping hand", points: "2 each, up to 4", how: "The team helped another team (not by giving away a surprise answer)." },
  { what: "Discovery", points: "2 each, up to 6", how: "A useful feature not on any card – show it to the facilitator (e.g. Get inspired, Calendar subscribe, Mine filter)." },
  { what: "Teamwork", points: "3", how: "Every team member drove the device at least once." },
  { what: "Surprise challenge", points: "2 each", how: "Answered with where to click in MESA, not just in words." },
];

export const DEBRIEF = ["What did you discover?", "What will you use MESA for most often?", "What is still unclear?"];

export const RUNNING_LATE = [
  "Skip the bonus challenges and the surprise challenge.",
  "Mission 03: only actions 1 and 4.",
  "Mission 05: sugar note only – ideas are in the Academy.",
];
