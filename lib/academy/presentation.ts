// Operation MESA's presentation (docs/academy/README.md): the slides the
// facilitator projects, their notes, and what the room does in each stage.
//
// The room practises on the staging site: everyone signs in with their own
// Google account and does the real steps on demo data; the facilitator plays
// the Events team, an OC and Finance in a second browser through staging's
// demo sign-in, pressing MESA's real buttons on the projector. Nothing here talks
// to the database – the slides are content, the stage lives in the browser.
//
// Pure: no React (tests/unit/academyPresentation.test.ts).
import { MISSIONS } from "./missions";
import { PHASES } from "./bigPicture";
import type { MissionId } from "./types";

export interface Stage {
  key: string;
  title: string;
  /** Planned minutes (the presenter's clock turns orange when over). */
  minutes: number;
  mission?: MissionId;
  /** A mission's second part, named on the slide. */
  part?: string;
  /** The projector: one headline, a few lines. */
  screen: { headline: string; lines: string[] };
  /** What the room does – on the slide; the room stays in MESA. */
  tasks: string[];
  /** The facilitator's notes (presenter view only). */
  say: string[];
  hints?: string[];
  /** What the facilitator does as a demo team member (staging's demo sign-in), MESA's real buttons. */
  play?: { as: "Events team" | "Finance team" | "OC (organiser)"; steps: string[] };
  /** Steps inside the stage: the big picture's phases, revealed one by one. */
  steps?: number;
}

export const STAGES: Stage[] = [
  {
    key: "welcome",
    title: "Welcome",
    minutes: 0,
    screen: { headline: "Operation MESA", lines: ["Open MESA on your phone and sign in with your ESN Google account.", "Everyone on their own phone – no teams."] },
    tasks: ["Sign in to the practice site.", "Accept the confidentiality rules – every member's first step."],
    say: [
      "While people come in: help everyone sign in. Phones work; a laptop helps for Mission 04.",
      "Today we use the practice site: real MESA, made-up events and people – press every button.",
    ],
    hints: ["Sign-in fails? Check it's the ESN Google account, not a private one.", "No phone or laptop? They sit with a neighbour and watch – and do the missions in the Academy afterwards."],
  },
  {
    key: "brief",
    title: "Mission briefing",
    minutes: 3,
    screen: {
      headline: "Your mission. Your team. Your MESA.",
      lines: ["Five missions. The tasks are on this screen – you stay in MESA.", "Everyone on their own phone: your form, your event, your receipt.", "No race. Stuck? Hand up – or open the mission in MESA Academy: every step, with screenshots."],
    },
    tasks: ["Open MESA on Home and keep it open – the tasks come on this screen.", "Check that Home greets you by your name."],
    say: [
      "Welcome to Operation MESA! In 40 minutes you'll know your way around MESA – the app for every event, volunteer slot and euro.",
      "You stay in MESA the whole time – the tasks are on this screen. Each mission is also a page in MESA Academy, with every step and screenshots: for when you're stuck, and for later.",
      "I'll play the Events team, an OC and Finance on the big screen – you'll see what happens on their side.",
    ],
  },
  {
    key: "flow",
    title: "The big picture",
    minutes: 4,
    screen: { headline: "One month of events – every team in it", lines: [] },
    tasks: ["Find where you come in as a member (🙋 row).", "Which team approves an event's price?"],
    say: [
      "Before we open the app: how does a month of events work here? Six teams, six phases.",
      "Ideas by the 7th, the volunteer form until the 15th, the roster about the 17th, descriptions by the 20th – all in the month before.",
      "Then the event month: posted, advertised, run – and the hand-in and payout afterwards.",
      "Each box is a place in MESA. The five missions take you there – starting with the one you'll see most: Home.",
    ],
    hints: ["→ reveals the next phase. The whole picture: Academy → Big picture."],
    steps: PHASES.length,
  },
  {
    key: "m1",
    title: "Mission 01 – Your Basecamp",
    minutes: 4,
    mission: "basecamp",
    screen: { headline: "Your Basecamp", lines: ["Home answers one question: what's next for me?"] },
    tasks: ["Home: what's waiting in Your priorities?", "My events: what's there – and why might it be empty?", "Name the three places MESA's news reaches you."],
    say: ["Open Home. Three figures, Your priorities, what's coming up.", "There's no inbox in MESA – so where does news reach you?"],
    hints: ["The three places: Your priorities on Home, the badges in the navigation, Google Chat.", "Phone: the bottom bar, then Menu.", "Your priorities shows the open volunteer form – that's Mission 02."],
  },
  {
    key: "m2",
    title: "Mission 02 – Event Explorer",
    minutes: 6,
    mission: "events",
    screen: { headline: "Event Explorer", lines: ["Find an event you'd go to – then volunteer for real."] },
    tasks: ["Calendar → ESN events: open an event and find when, where, how much.", "Volunteer → ESN events: rank at least two events, say how many you can do, submit.", "Find the three ways to volunteer (the three tabs)."],
    say: [
      "Calendar → ESN events: open one and read it like a detective – when, where, how much, who.",
      "Then Volunteer: rank at least two events and submit. It's locked afterwards – like the real thing.",
      "When everyone's in, I'm the Events team: I close the form and run the allocation. Watch the screen.",
    ],
    hints: ["Rank = how keen you are: Top choice beats Happy to.", "Submit asks once more – confirm in the dialog."],
    play: {
      as: "Events team",
      steps: ["Team → Events: open next month's card.", "“Close form now” → Close the form.", "“Run allocation” – read the summary out loud: how many placed, top choices met."],
    },
  },
  {
    key: "m3",
    title: "Mission 03 – Teamwork Makes MESA Work",
    minutes: 4,
    mission: "teamwork",
    screen: { headline: "Teamwork Makes MESA Work", lines: ["You've got an event. Meet your team."] },
    tasks: ["My events: open the event you were placed on.", "Team: who's the OC, who helps?", "Status: what's done before, on the day, after?", "Find Drop out – don't press it."],
    say: [
      "First I confirm the roster – now everyone sees it. Check My events: that's your event.",
      "Open it: who's the OC, who helps, what does Status say is done? The Chat space is where the team talks.",
      "Find where you'd drop out – and why the reason matters. Don't press it.",
    ],
    hints: ["Not placed? That happens in real months too – look at your neighbour's event.", "The Chat welcome messages: Admin → Demo outbox on the practice site."],
    play: { as: "Events team", steps: ["“Confirm roster” → Confirm roster.", "Show one event's team on the big screen."] },
  },
  {
    key: "day",
    title: "The event day and the hand-in",
    minutes: 8,
    mission: "teamwork",
    part: "part 2 · on the day and after",
    screen: { headline: "The event day and the hand-in", lines: ["Tonight's Language Café is on – and you're the participants."] },
    tasks: [
      "Scan the QR code on the big screen and sign in to the attendance list – tick “Recognise me on the feedback page”.",
      "When the message is on the screen: open its /feedback link, rate the Language Café and thank the OC.",
      "Name the hand-in steps that close an event.",
    ],
    say: [
      "I'm now Chloe, the OC of tonight's Language Café – and you're its participants. Scan the code and sign in: that list counts for ESN's funding.",
      "The team sold ESNcards, so there's a cash box: count at the start, count at the end, the OC signs it off, Finance checks it.",
      "Event over: I sign the list off with the headcount. Then the feedback link goes to the WhatsApp group – that's you now.",
      "And the hand-in: attendance, photos, the report, receipts. An event is done when that bar is full – do it the same evening or the next day.",
      "Last on the hand-in: Report & debrief – for ESN, and for whoever runs this event next, who reads it on the Playbook tab. Before your own event, read what the last team left there.",
    ],
    hints: [
      "Nothing happens after scanning? Open the link under the QR code by hand.",
      "Helpers can check people in, count the cash box, say “No photos taken” and register their own receipts – the sign-offs and the report are the OC's.",
      "Not recognised on /feedback? Pick the event and your name – the opt-in at sign-in skips that.",
      "Ratings show on the Feedback tab from 3 responses. In real life the message goes to the WhatsApp group the day after.",
    ],
    play: {
      as: "OC (organiser)",
      steps: [
        "My events → Language Café (today) → Attendance → “Show QR full screen”. Wait until the room has signed in; show Participants.",
        "Cash → “End and count the box” → count → “Confirm the end count” → “Close and sign off”.",
        "Attendance → “Finish & sign off” → the headcount → “Sign off & close”.",
        "Feedback → “Copy message”: show the link and let the room rate the event; then the ratings and the thank-yous waiting for your OK.",
        "Hand-in → Photos: “No photos taken…”; Report: write “What went well?” together with the room → “Save the report”. Show the bar filling up.",
        "Hand-in → Report & debrief: ask the room for one tip for “What should the next team do differently?”.",
      ],
    },
  },
  {
    key: "m4",
    title: "Mission 04 – Follow the Money",
    minutes: 4,
    mission: "money",
    screen: { headline: "Follow the Money", lines: ["You bought snacks for the office. Get your money back."] },
    tasks: ["Expenses → Expense not for an event: register €6.40 for snacks.", "Find your claim and its step.", "Watch it move when Finance has your paper receipt."],
    say: [
      "You bought snacks for €6.40. Expenses → Expense not for an event → register it.",
      "After an event, the same goes on the event's Hand-in tab – that's where most claims start.",
      "I'm Finance now: “Paper receipt received”, then “Approve”. In real life: no photos – the paper receipt goes to Finance.",
    ],
    hints: ["“Pay me by”: Decide later is fine today.", "The steps: Registered → Paper receipt received → Checked → Paid."],
    play: {
      as: "Finance team",
      steps: [
        "Team → Finance → Claims.",
        "“Paper receipt received” on two or three claims.",
        "“Approve” one – the room sees the step move in Expenses.",
        "Cash boxes: “Mark checked” on the Language Café's box – the last step of the cash box.",
      ],
    },
  },
  {
    key: "m5",
    title: "Mission 05 – Make MESA Better",
    minutes: 4,
    mission: "community",
    screen: { headline: "Make MESA Better", lines: ["Thank someone. Bring an idea."] },
    tasks: ["Sugar → thank someone in this room – say what they did.", "Ideas → propose an idea for an event.", "Where do wishes for the app go?"],
    say: ["Two ways to make MESA better: thank people, and bring ideas.", "A sugar note to someone in this room – specific, not “thanks for everything”. Then pitch an event idea."],
    hints: ["Good pitch: what it is, why internationals would love it, rough costs.", "App wishes go to the Feedback button, not to Ideas."],
  },
  {
    key: "debrief",
    title: "Debrief",
    minutes: 3,
    screen: { headline: "Mission accomplished", lines: ["What did you discover?", "What will you use MESA for most often?", "What is still unclear?"] },
    tasks: ["Your answers – out loud.", "Shout-out: who helped you today?"],
    say: [
      "A few answers from the room to each question. Then a shout-out: who helped you today? Let them hear it.",
      "Missed something? Everything is in MESA Academy, at your own pace – and the Quick Reference is yours to keep.",
      "Anything that confused you today: send it with the Feedback button.",
    ],
  },
  {
    key: "end",
    title: "Thank you",
    minutes: 0,
    screen: { headline: "You're MESA ready", lines: ["Keep going at your own pace: MESA Academy – your role's path, the Quick Reference."] },
    tasks: [],
    say: ["Thank everyone. Afterwards: Admin → Demo data → reset the demo data, so the next workshop starts fresh."],
  },
];

export const TOTAL_MINUTES = STAGES.reduce((n, s) => n + s.minutes, 0);

export const stageAt = (i: number) => STAGES[Math.max(0, Math.min(STAGES.length - 1, i))];

export const missionNumber = (id?: MissionId) => MISSIONS.find((m) => m.id === id)?.number ?? null;

export interface Position {
  stage: number;
  step: number;
}

/** The next (dir 1) or previous (-1) position; the big picture's phases are steps of their stage. Null at either end. */
export function move(at: Position, dir: 1 | -1): Position | null {
  const s = stageAt(at.stage);
  if (s.steps && at.step + dir >= 0 && at.step + dir < s.steps) return { stage: at.stage, step: at.step + dir };
  const next = at.stage + dir;
  if (next < 0 || next >= STAGES.length) return null;
  const t = STAGES[next];
  return { stage: next, step: dir === -1 && t.steps ? t.steps - 1 : 0 };
}
