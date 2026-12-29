// Operation MESA's presentation (docs/academy/README.md): the slides the
// facilitator projects, their notes, and what the room does in each stage.
//
// The room practises on the staging site: everyone gets a practice
// account of their own there (docs/STAGING.md, "Workshops – practice accounts":
// a demo member with an event to run) and does the real steps on demo data; the
// facilitator plays the Events team, an OC and Finance in a second browser through
// the shared roles of staging's demo sign-in, pressing MESA's real buttons on the projector. Nothing here talks
// to the database – the slides are content, the stage lives in the browser.
//
// Pure: no React (tests/unit/academyPresentation.test.ts).
import { MISSIONS } from "./missions";
import { PHASES } from "./bigPicture";
import type { MissionId } from "./types";

/** A situation from real life: the room says what it would do, then the answer comes up. */
export interface Case {
  title: string;
  situation: string;
  question: string;
  answer: string;
}

/** In the order of an event's life, and only what the room has just learned. About a minute each. */
export const CASES: Case[] = [
  {
    title: "A free evening",
    situation: "The volunteer form is closed, but you'd have time to help this week.",
    question: "Where in MESA do you see who still needs someone?",
    answer: "On Home, under Help wanted. Claim the open slot and confirm: the OC is told, and you're added to the event's Chat space.",
  },
  {
    title: "Your plans change",
    situation: "You're a helper on Thursday, and you've just been given a work shift.",
    question: "What do you do, and what do you leave out?",
    answer: "Drop out on the event's page, as early as you can, and help find someone in the Chat space. A reason is optional. Nothing about your health.",
  },
  {
    title: "Tickets on a trip",
    situation: "You're on a weekend trip and the group wants to see a museum. The tickets aren't in the trip's approved budget.",
    question: "What do you do before you buy them?",
    answer: "Ask Finance first. Only what's in the approved budget can be bought without asking. And keep the paper receipt.",
  },
  {
    title: "Still no money",
    situation: "A teammate registered a receipt three weeks ago. Their Expenses page still says Registered.",
    question: "What's missing?",
    answer: "The paper receipt. Finance can only check it once they have it. Then it's paid with the next monthly payout.",
  },
];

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
  /** Steps inside the stage: the big picture's phases, or each case and its answer. */
  steps?: number;
}

export const STAGES: Stage[] = [
  {
    key: "welcome",
    title: "Welcome",
    minutes: 0,
    screen: { headline: "Operation MESA", lines: ["Open the practice site on your phone, type the access code and get your practice account.", "Everyone on their own phone – no teams."] },
    tasks: ["Type the access code, then your first name → Get my practice account.", "Accept the confidentiality rules – every member's first step.", "How visible do you want to be? → Skip. Where do you want to start? → Go straight to the app."],
    say: [
      "While people come in: help everyone get a practice account. Say the access code out loud – it isn't on the slide. Phones work; a laptop helps for the description in Mission 03.",
      "No Google account needed: the practice account is a made-up member with an event of their own next month.",
      "Today we use the practice site: real MESA, made-up events and people – press every button.",
    ],
    hints: ["Signed out, or lost the page? Same phone, same site: “Get my practice account” leads back to your event while you're signed in; otherwise it makes a new account – that's fine.", "“All practice accounts are in use”? Admin → Demo data → Reset demo data frees them – before the workshop, not during it.", "No phone or laptop? They sit with a neighbour and watch – and do the missions in the Academy afterwards."],
  },
  {
    key: "brief",
    title: "Mission briefing",
    minutes: 2,
    screen: {
      headline: "Your mission. Your team. Your MESA.",
      lines: ["Five missions. The tasks are on this screen – you stay in MESA.", "Everyone on their own phone: your form, your event, your receipt.", "No race. Stuck? Hand up – or open the mission in MESA Academy."],
    },
    tasks: ["Open MESA on Home and keep it open – the tasks come on this screen.", "Open Home: it greets you by the name you typed."],
    say: [
      "Welcome to Operation MESA! In 40 minutes you'll know your way around MESA – the app for every event, volunteer slot and euro.",
      "You stay in MESA the whole time – the tasks are on this screen. Each mission is also a page in MESA Academy, for when you're stuck and for later.",
      "I'll play the Events team, an OC and Finance on the big screen – you'll see what happens on their side.",
    ],
  },
  {
    key: "flow",
    title: "The big picture",
    minutes: 3,
    screen: { headline: "One month of events – every team in it", lines: [] },
    tasks: ["Find where you come in as a member (🙋 row).", "Which team approves an event's price?"],
    say: [
      "Before we open the app: how does a month of events work here? Six teams, six phases.",
      "Ideas by the 7th, the volunteer form until the 15th, the roster about the 17th, descriptions by the 20th – all in the month before.",
      "Then the event month: posted, advertised, run – and the hand-in and payout afterwards.",
      "The missions follow the same way: Home first, then from the idea to the team, the event, the money and the thank-you.",
    ],
    hints: ["→ reveals the next phase. The whole grid: Academy → Big picture."],
    steps: PHASES.length,
  },
  {
    key: "m1",
    title: "Mission 01 – Your Basecamp",
    minutes: 3,
    mission: "basecamp",
    screen: { headline: "Your Basecamp", lines: ["Home answers one question: what's next for me?"] },
    tasks: ["Home: what's waiting in Your priorities?", "My events: which event is yours – and what's your role?", "Name the two places MESA's news reaches you."],
    say: ["Open Home. Three figures, Your priorities, what's coming up.", "There's no inbox in MESA – so where does news reach you?"],
    hints: ["The two places: in MESA (Home, and the badges in the navigation) and in Google Chat.", "Phone: the bottom bar, then Menu.", "Your practice event is next month, and you're its OC. The volunteer form in Your priorities is Mission 02."],
  },
  {
    key: "m2",
    title: "Mission 02 – From Idea to Team",
    minutes: 7,
    mission: "events",
    screen: { headline: "From Idea to Team", lines: ["Every event starts as an idea – and needs a team."] },
    tasks: ["Ideas → Propose an idea: a title, a one-line pitch and a date.", "Calendar → ESN events: open an event and find when, where, how much.", "Volunteer → ESN events: rank at least two events, say how many you can do, submit."],
    say: [
      "It starts with an idea: pitch one in a line – what it is, why internationals would love it. The Events team builds the month from these.",
      "The month is on the Calendar: open an event – when, where, how much, who.",
      "Then Volunteer: rank at least two events and submit. It's locked afterwards – like the real thing.",
      "When everyone's in, I'm the Events team: I close the form and run the allocation. Watch the screen.",
    ],
    hints: ["Rank = how keen you are: Top choice beats Happy to.", "Submit asks once more – confirm in the dialog.", "The three ways to volunteer are the three tabs: ESN events, Office hours & Stammtisch, Trips & big events."],
    play: {
      as: "Events team",
      steps: ["Team → Events: show the ideas coming in, then open the month whose form is open (the month after next).", "“Close form now” → Close the form.", "“Run allocation” – read the summary out loud: how many placed, top choices met."],
    },
  },
  {
    key: "m3",
    title: "Mission 03 – Teamwork Makes MESA Work",
    minutes: 4,
    mission: "teamwork",
    screen: { headline: "Teamwork Makes MESA Work", lines: ["You're the OC of an event. Meet your team – and get it ready."] },
    tasks: ["My events: open your practice event. Team: who helps?", "Description: start it and write the introduction. What do the checks still miss?", "Status: what's done before, on the day, after?"],
    say: [
      "First I confirm the roster – now everyone sees it. Check My events: were you placed? Your practice event is there too.",
      "Open your practice event: you're the OC, two helpers are on it. In real life the Chat space is where you talk.",
      "The description comes first: you write it, Comms approves the text, Finance the price – then MESA posts it. Two minutes: start yours.",
    ],
    hints: ["Not placed from the form? That happens in real months too – your practice event is yours either way.", "The description saves as you type; nobody has to finish it today.", "The Chat welcome messages: Admin → Demo outbox on the practice site."],
    play: { as: "Events team", steps: ["“Confirm roster” → Confirm roster. With places still free it says “Confirm incomplete roster” → Confirm anyway.", "Show one event's team on the big screen."] },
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
      "Last, the Playbook tab: the debrief for whoever runs this event next. And before your own event, read what the last team left there.",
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
        "Attendance → the headcount (“Sign off now” opens the box if the café is still on) → “Sign off & close sign-ins” → “Sign off & close”.",
        "Feedback → “Copy message”: show the link and let the room rate the event; then the ratings and the thank-yous waiting for your OK.",
        "Hand-in → Photos: “No photos taken…”; Report: write “What went well?” together with the room, and ask for one tip for “What should the next team do differently?” → “Save the report”. Show the bar filling up.",
        "Playbook: show the debrief with the room's tip – that is what the next team reads first.",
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
      "I'm Finance now: “Receipt in”, then “Approve”. In real life: no photos – the paper receipt goes to Finance.",
    ],
    hints: ["“Pay me by”: Decide later is fine today.", "The steps: Registered → Paper receipt received → Checked → Paid."],
    play: {
      as: "Finance team",
      steps: [
        "Team → Finance → Claims.",
        "“Receipt in” on two or three claims.",
        "“Approve” one – the room sees the step move in Expenses.",
        "Cash boxes: “Mark checked” on the Language Café's box – the last step of the cash box.",
      ],
    },
  },
  {
    key: "m5",
    title: "Mission 05 – Make MESA Better",
    minutes: 2,
    mission: "community",
    screen: { headline: "Make MESA Better", lines: ["Say thank you – and what should be better."] },
    tasks: ["Sugar → thank someone in this room – say what they did.", "Find the Feedback button: that's where wishes for the app go."],
    say: ["The event is over and paid for. Now the two things that make the next one better: a thank-you, and feedback.", "A sugar note to someone in this room – specific, not “thanks for everything”. Then it starts again, with the next idea."],
    hints: ["Everyone with a practice account is in the To field, with “(practice)” after the name.", "App wishes go to the Feedback button, not to Ideas."],
  },
  {
    key: "cases",
    title: "What would you do?",
    minutes: 4,
    screen: { headline: "What would you do?", lines: ["Four situations that really happen. Talk to your neighbour, then say it out loud."] },
    tasks: [],
    say: [
      "Now without my help: four situations from real life, about a minute each.",
      "Read the situation out, give them 20 seconds with their neighbour, take one or two answers. Then → shows the answer.",
      "Short on time? Take the first two and jump to the debrief.",
    ],
    hints: ["Nobody answers? Ask them to look for it in MESA: it's all in there."],
    steps: CASES.length * 2,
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
    screen: { headline: "You're MESA ready", lines: ["Keep going at your own pace: MESA Academy, and the Quick Reference for when you have an event."] },
    tasks: [],
    say: ["Thank everyone. Afterwards: Admin → Demo data → Reset demo data – it removes the practice accounts – and change the access code."],
  },
];

export const TOTAL_MINUTES = STAGES.reduce((n, s) => n + s.minutes, 0);

export const stageAt = (i: number) => STAGES[Math.max(0, Math.min(STAGES.length - 1, i))];

export const missionNumber = (id?: MissionId) => MISSIONS.find((m) => m.id === id)?.number ?? null;

export interface Position {
  stage: number;
  step: number;
}

/** The next (dir 1) or previous (-1) position; a stage's steps come first. Null at either end. */
export function move(at: Position, dir: 1 | -1): Position | null {
  const s = stageAt(at.stage);
  if (s.steps && at.step + dir >= 0 && at.step + dir < s.steps) return { stage: at.stage, step: at.step + dir };
  const next = at.stage + dir;
  if (next < 0 || next >= STAGES.length) return null;
  const t = STAGES[next];
  return { stage: next, step: dir === -1 && t.steps ? t.steps - 1 : 0 };
}

/** Which case a step of the cases stage is on, and whether its answer is out. */
export const caseAt = (step: number) => ({ index: Math.floor(step / 2), case: CASES[Math.min(CASES.length - 1, Math.floor(step / 2))], answered: step % 2 === 1 });
