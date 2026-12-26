// Scenarios: short situations a new member really meets, each solved in the
// Academy with instant feedback – a wrong answer says why and links to the
// part of the mission that explains it, a right one says why it matters.
// Practice only: nothing here touches MESA (no claims, registrations,
// drop-outs or payments).
//
// Every fact restates the missions (lib/academy/missions.ts), which were
// checked against the app; the hotspots use the real screenshots' markers
// (lib/academy/shots.json). Tests: tests/unit/academyScenarios.test.ts.
import type { MissionId, Scenario } from "./types";

export const SCENARIOS: Scenario[] = [
  // Mission 01
  {
    id: "sc-monday",
    mission: "basecamp",
    kind: "hotspot",
    title: "Monday morning",
    situation: "You open MESA before a lecture. You want to know whether anything is waiting for you – a form, a receipt, a step for your event.",
    question: "Tap the part of Home that lists what waits for you, most urgent first.",
    shot: "home",
    answer: 3,
    right: "Your priorities – each item with its deadline and a button straight to it.",
    feedback: {
      1: "The navigation takes you to pages one by one. Home already gathers what needs you from all of them.",
      2: "Close: Your to-dos counts them. The list itself, with deadlines and buttons, is just below.",
      4: "Help wanted lists events that still need someone – not things waiting for you.",
      5: "Feedback goes to IT, for problems with the app.",
    },
    why: "Whatever MESA needs from you shows up in Your priorities and disappears once it's done. Checking it is all it takes to never miss a deadline.",
    learn: "read-home",
  },
  // Mission 02 – scenario 1: joining an event
  {
    id: "sc-join",
    mission: "events",
    kind: "choice",
    title: "Joining an event",
    situation: "You've just joined ESN MESA and want to meet other members.",
    question: "Where do you find an event you'd like to go to or help at?",
    choices: [
      { text: "On the Calendar (filter: ESN events) – or in Coming up in MESA on Home", correct: true, feedback: "The Calendar lists everything that's on." },
      { text: "In Ideas", feedback: "Ideas is where events start, as proposals. Scheduled events are on the Calendar." },
      { text: "Wait until MESA writes to you in Google Chat", feedback: "MESA writes in the Chat spaces of events you're already on. To find new ones, open the Calendar." },
    ],
    why: "Open an event to see its date, place, price and team. Help wanted on Home shows the events that still need someone – helping at one is a way to get to know the team. (Participants' tickets aren't sold in MESA: Comms sets up each event's pretix page and advertises it.)",
    learn: "browse",
  },
  {
    id: "sc-one-more-helper",
    mission: "events",
    kind: "hotspot",
    title: "One more helper",
    situation: "An event next week still needs a helper, and you're free that evening.",
    question: "On its page, tap where you put yourself down.",
    shot: "event-open-slot",
    answer: 2,
    right: "Open slots – Claim the OC slot or Claim a helper slot.",
    feedback: {
      1: "These are the event's facts: date, place, price and status. Free places are lower down.",
      3: "Team shows who's on it already. Free places are under Open slots.",
    },
    why: "MESA asks you to confirm first (“Help at …?”). After Yes, I'll help, the OC is told and you're added to the event's Chat space.",
    learn: "claim",
  },
  // Mission 03 – scenarios 4, 2, 5, 6, in the order of the event
  {
    id: "sc-team-talk",
    mission: "teamwork",
    kind: "match",
    title: "Working in an event team",
    situation: "You're helping organise an event. Questions come up during the week.",
    question: "Where do you find or ask each of these?",
    pairs: [
      { left: "A question for the whole event team", right: "The event's Chat space" },
      { left: "Your next step for the event", right: "My events" },
      { left: "Who is OC and who helps", right: "Team, on the event page" },
      { left: "Whether the description is published yet", right: "Status, on the event's Overview" },
    ],
    hint: "Conversations go where the team talks; facts about the event are on its page; your own next step is on your own page.",
    why: "The Chat space has the OC, the helpers and the Events, Comms, HR and Board teams in one conversation – and MESA posts there too. So nobody has to ask the same thing twice.",
    learn: "my-team",
  },
  {
    id: "sc-cant-make-it",
    mission: "teamwork",
    kind: "choice",
    title: "Plans change",
    situation: "You're down as a helper at Thursday's quiz night – and just got a shift at work.",
    question: "What do you do?",
    choices: [
      { text: "Drop out on the event page (next to your name under Team) and help find a replacement in its Chat space", correct: true, feedback: "That's the whole move." },
      { text: "Nothing – one helper less won't matter", feedback: "The team would be short without knowing. Dropping out turns your place into an open slot anyone can claim." },
      { text: "Write the Events team an e-mail explaining the reason in detail", feedback: "Drop out in MESA itself. The reason is optional and only the OC and the Events team see it – “can't make it” is enough, no health details." },
    ],
    why: "Your place becomes an open slot every member sees, and the OC is told at once. A week ahead it's easy to fill – the night before, it isn't.",
    learn: "drop-out",
  },
  {
    id: "sc-after-event",
    mission: "teamwork",
    kind: "match",
    title: "Finishing an event",
    situation: "Your event was last night. The OC asks in Chat: “What's still missing for the hand-in?”",
    question: "Who does what now?",
    pairs: [
      { left: "Write the event report", right: "The OC" },
      { left: "Post the participants' feedback link (Copy message)", right: "The OC" },
      { left: "Register receipts", right: "Everyone, their own" },
      { left: "Check the paper receipts and pay them back", right: "Finance" },
      { left: "Upload it to ESN Activities", right: "Comms and the board" },
    ],
    hint: "The Hand-in tab's bar shows every step. The OC owns the report and the feedback; receipts are personal.",
    why: "A finished hand-in gets the event ESN's funding (the attendance list), the team its money back (the receipts) – and with the debrief, read on the Playbook, the next team a head start.",
    learn: "hand-in",
  },
  {
    id: "sc-ran-before",
    mission: "teamwork",
    kind: "hotspot",
    title: "An event that ran before",
    situation: "You're OC of a board game night that ran last semester too. You'd rather not start from an empty page.",
    question: "Tap where you copy the last team's prep work and materials into your event.",
    shot: "playbook",
    answer: 3,
    right: "Take over the lists – the last run's prep work and materials become yours, nothing ticked.",
    feedback: {
      1: "That's the Playbook tab – the right place. Now find the button that copies the lists.",
      2: "Read these lessons first! The button that copies the lists into this run is further down.",
    },
    why: "You start with what worked last time – and after your event, your debrief does the same for the next team.",
    learn: "playbook",
  },
  // Mission 04 – scenario 3: event expenses
  {
    id: "sc-own-money",
    mission: "money",
    kind: "choice",
    title: "You paid for the snacks",
    situation: "You bought €12.40 of snacks for your event with your own money.",
    question: "How do you get it back?",
    choices: [
      { text: "Register it on the event's Hand-in tab → Receipts, then hand the paper receipt to Finance", correct: true, feedback: "Register it, then hand in the paper." },
      { text: "Send Finance a photo of the receipt", feedback: "MESA never takes photos of receipts: German law requires the original paper receipt." },
      { text: "Take it out of the event's cash box", feedback: "The cash box is for what the team sells on the day; it's counted and checked by Finance. Your spending is a claim." },
    ],
    why: "Registering tells Finance what to expect. With the paper receipt in and your Payout details entered once, it's paid with the next monthly payout.",
    learn: "register",
  },
  {
    id: "sc-claim-order",
    mission: "money",
    kind: "order",
    title: "Where's my money?",
    situation: "A teammate registered a receipt three weeks ago and asks why it hasn't been paid.",
    question: "Put a claim's steps in order.",
    items: ["Registered", "Paper receipt received", "Checked", "Paid"],
    hint: "Finance can't check what it doesn't have yet.",
    why: "Expenses shows which step each claim is at. Stuck at Registered? Then it's the member's turn: the paper receipt still has to reach Finance.",
    learn: "follow",
  },
  // Mission 05
  {
    id: "sc-where-goes",
    mission: "community",
    kind: "match",
    title: "After your first month",
    situation: "Four things are on your mind.",
    question: "Where does each one go?",
    pairs: [
      { left: "Someone covered your office hour at short notice", right: "Sugar → Thank someone" },
      { left: "A pub quiz for the new exchange students", right: "Ideas → Propose an idea" },
      { left: "You couldn't find Expenses on your phone", right: "The Feedback button" },
      { left: "A question about your event's meeting point", right: "The event's Chat space" },
    ],
    hint: "Thanks go to people, event plans to the Events team, app problems to IT, event questions to the team.",
    why: "Each lands straight with the people who can act on it – the person you thank, the Events team, IT, your event team.",
    learn: "feedback",
  },
];

export const scenariosOf = (mission: MissionId) => SCENARIOS.filter((s) => s.mission === mission);

/** The progress id of a scenario solved ("events:sc-join"). */
export const scenarioKey = (s: Scenario) => `${s.mission}:${s.id}`;
