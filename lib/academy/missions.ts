// MESA Academy's five missions, in the order of an event's life. The rules
// that keep them short and true (docs/academy/README.md; tested in
// tests/unit/academyContent.test.ts):
//   - every task works for every member, on any day: no event of your own, no
//     open form, no free slot needed. What needs an event is in yourEvent.ts;
//   - a part has at most four steps and at most one task and exactly one question;
//   - **bold** is a label exactly as the app shows it, and nothing else. The
//     test looks each one up in the app's code, so a renamed button fails it;
//   - no numbers the team can change in MESA (rates, dates, deadlines).
import { ACADEMY_CONFIG } from "./config";
import type { Mission, MissionId } from "./types";

export const MISSIONS: Mission[] = [
  {
    id: "basecamp",
    number: "01",
    title: "Your Basecamp",
    objective: "Know where to look when you open MESA, and how MESA reaches you.",
    minutes: 4,
    emoji: "🏕️",
    parts: [
      {
        id: "read-home",
        title: "Read your Home",
        purpose: "Home collects everything MESA needs from you, so you never have to check page by page.",
        steps: [
          "**Your priorities** lists what waits for you, most urgent first, with a button straight to it.",
          "**Help wanted** shows events, office hours and Stammtisch that still need someone.",
          "**Coming up in MESA** shows what's on in the next weeks.",
        ],
        shot: "home",
        tasks: [
          {
            id: "figures",
            text: "Look at Your priorities on Home.",
            href: "/",
            spot: "#priorities",
            ask: {
              kind: "choice",
              question: "Is anything waiting for you?",
              choices: [
                { text: "Yes", correct: true, feedback: "The button next to it takes you straight there." },
                { text: "No, nothing", correct: true, feedback: "That's normal when you're new. It fills up once you volunteer." },
              ],
            },
          },
        ],
        check: {
          id: "m1-start",
          question: "You open MESA and don't know what to do first. Where do you look?",
          choices: [
            { text: "The Calendar", feedback: "The Calendar shows what's on, but not what needs you. That's on Home." },
            { text: "Home, under Your priorities", correct: true, feedback: "Right. What's done disappears from the list by itself." },
            { text: "Ideas", feedback: "Ideas is for proposing events. What needs you is on Home." },
          ],
        },
      },
      {
        id: "news",
        title: "How MESA reaches you",
        purpose: "MESA has no inbox. News comes in two places, so it's worth knowing both.",
        steps: [
          "In MESA: on Home, and as a small badge next to **Volunteer** or **Sugar** in the navigation.",
          "In Google Chat: every event team has its own Chat space, and MESA sends you direct messages, for example reminders.",
        ],
        tasks: [
          {
            id: "chat",
            text: "Open Google Chat, on your phone too.",
            ask: {
              kind: "choice",
              question: "Are its notifications on?",
              choices: [
                { text: "Yes", correct: true, feedback: "Good. Then you hear about changes to your events in time." },
                { text: "Not yet", correct: true, feedback: "Turn them on in Google Chat's settings, so you don't miss a change to your event." },
              ],
            },
          },
        ],
        note: "Want events in your own calendar as well? The Calendar page shows how.",
        check: {
          id: "m1-inbox",
          question: "You're helping at an event and its date changes. Where do you hear about it?",
          choices: [
            { text: "In the event's Chat space", correct: true, feedback: "Right. MESA posts it there, and your event team talks there too." },
            { text: "In MESA's inbox", feedback: "MESA has no inbox. It tells the team in the event's Chat space." },
            { text: "By e-mail", feedback: "MESA uses Google Chat for messages, not e-mail." },
          ],
        },
      },
      {
        id: "sign-in",
        title: "Your account and your roles",
        purpose: "You sign in with your @esnmesa.org Google account, on phone and laptop. There's no extra password.",
        steps: [
          "The menu behind your initials (top right) shows your roles. They decide which team pages you see.",
          "They usually come from the Google groups you're in. You can't change them yourself.",
          "**Profile & visibility**, in the same menu: choose whether thank-you notes to or from you may appear on our website.",
        ],
        tasks: [
          {
            id: "roles",
            text: "Open the menu behind your initials, at the top right.",
            spot: '[data-testid="profile-button"]',
            ask: {
              kind: "choice",
              question: "What does it show right below your name and e-mail address?",
              choices: [
                { text: "Your next event", feedback: "That's on Home. Look below your e-mail address." },
                { text: "Your roles", correct: true, feedback: "Right. They decide which team pages you see." },
                { text: "Your open receipts", feedback: "Those are on Expenses. Look below your e-mail address." },
              ],
            },
          },
        ],
        note: "On a phone, the bar at the bottom has Home, My events, Calendar and Sugar. Menu opens every other page.",
        check: {
          id: "m1-roles",
          question: "You joined a team, but MESA doesn't show its role. What do you do?",
          choices: [
            { text: "Pick the role in your profile", feedback: "You can't pick roles. They come from your Google groups." },
            { text: "Register a second time", feedback: "Your account is fine. Only the Google group is missing." },
            { text: "Tell IT", correct: true, feedback: "Right. You're probably missing from the team's Google group, and IT can fix that." },
          ],
        },
      },
    ],
    troubleshooting: [
      { q: "A teammate can't sign in.", a: "They need their @esnmesa.org Google account, not a private Gmail. If it still fails, they tell IT." },
      { q: "I see a page called No access.", a: "That page belongs to a team you're not in. Your own pages are in the navigation." },
    ],
  },
  {
    id: "events",
    number: "02",
    title: "From Idea to Team",
    objective: "Know how an idea becomes an event, and how you join its team.",
    minutes: 6,
    emoji: "🧭",
    parts: [
      {
        id: "idea",
        title: "It starts with an idea",
        purpose: "The Events team builds each month from members' ideas. Anyone can propose one.",
        steps: [
          "**Ideas** → **Propose an idea**: a title, a date, and a short pitch. What is it, why would internationals love it, what does it roughly cost?",
          "The page shows until when ideas for next month are due. Later ones go into the month after.",
          "The Events team accepts it, moves it, merges it with another one, or says “Not this time”.",
        ],
        tasks: [
          {
            id: "inspire",
            text: "Open Ideas and scroll to Get inspired.",
            href: "/ideas",
            spot: "#inspired-heading",
            ask: {
              kind: "choice",
              question: "What do you find there?",
              choices: [
                { text: "Next month's events", feedback: "Those are on the Calendar. Get inspired looks back, not ahead." },
                { text: "Ideas that were turned down", feedback: "No, these events really took place." },
                { text: "Earlier events you can propose again", correct: true, feedback: "Right. A good way to start if you have no idea of your own yet." },
              ],
            },
          },
        ],
        forReal: { text: "Got an idea? Propose it. You can withdraw it while it waits for the Events team.", href: "/ideas" },
        check: {
          id: "m2-idea",
          question: "Who usually organises the event if your idea is accepted?",
          choices: [
            { text: "The Events team", feedback: "They plan the month. The event itself is run by its organiser, the OC." },
            { text: "You, as its OC", correct: true, feedback: "Right. OC is short for organising committee. Rather not? Untick it in the form." },
            { text: "Whoever volunteers first", feedback: "The person with the idea gets it by default. Only if they don't want to does someone else step in." },
          ],
        },
      },
      {
        id: "browse",
        title: "Find an event and read its page",
        purpose: "Every event has one page that says when, where, how much and who.",
        steps: [
          "The **Calendar** lists everything. Filter it to **ESN events**, **Internal** or **Mine**.",
          "At the top of an event: date, place, price, and whether it's confirmed.",
          "**Team** shows the OC and the helpers. If someone is missing, you see **Open slots** there.",
          "**Description** is the text participants read.",
        ],
        shot: "event-open-slot",
        tasks: [
          {
            id: "pick",
            text: "Open any ESN event on the Calendar.",
            href: "/calendar",
            ask: {
              kind: "choice",
              question: "Where does its page name the OC?",
              choices: [
                { text: "Under Team", correct: true, feedback: "Right, together with the helpers." },
                { text: "In the Description", feedback: "That's the text for participants. Look for Team." },
                { text: "Nowhere", feedback: "It's there. Look for Team." },
              ],
            },
          },
        ],
        check: {
          id: "event-facts",
          question: "What will you not find on an event's page?",
          choices: [
            { text: "Who the OC is", feedback: "It's there, under Team." },
            { text: "The price", feedback: "It's there, at the top next to the date and place." },
            { text: "The team's phone numbers", correct: true, feedback: "Right. The team talks in the event's Chat space instead." },
          ],
        },
      },
      {
        id: "form",
        title: "The monthly volunteer form",
        purpose: "This is how most events get their team. One form a month, open for a few days.",
        steps: [
          "When it opens, it shows on Home with its deadline.",
          "For each event, say how much you'd like to be OC or helper, from **No** to **Top choice**. Then say how many events you can do.",
          "You submit once. After that your answers are locked.",
          "After the deadline the Events team confirms who does what. Your events then appear on **My events**.",
        ],
        shot: "volunteer",
        tasks: [
          {
            id: "open-form",
            text: "Open Volunteer.",
            href: "/volunteer",
            ask: {
              kind: "choice",
              question: "Is a form open right now?",
              choices: [
                { text: "Yes", correct: true, feedback: "Then it's worth filling in soon. The deadline is on the page." },
                { text: "No", correct: true, feedback: "That's normal for most of the month. The picture in the mission shows what a form looks like." },
              ],
            },
          },
        ],
        check: {
          id: "m2-form",
          question: "You submitted the form and want to change an answer. What now?",
          choices: [
            { text: "Ask the Events team to clear your answers", correct: true, feedback: "Right. Then you can answer again." },
            { text: "Edit it until the deadline", feedback: "Answers are locked as soon as you submit." },
            { text: "Fill in the form a second time", feedback: "It takes one answer per person and month." },
          ],
        },
      },
      {
        id: "claim",
        title: "Three more ways to help",
        purpose: "Missed the form, or want to do more? These are open all month.",
        steps: [
          "An open slot: on the event's page, claim it. MESA asks you to confirm, then tells the OC and adds you to the Chat space.",
          "**Office hours & Stammtisch**, under Volunteer: press **Help** on a date that still needs someone.",
          "**Trips & big events**, under Volunteer: press **I'd like to help**. The Events team picks the team.",
        ],
        tasks: [
          {
            id: "duty-find",
            text: "Look through the dates under Office hours & Stammtisch.",
            href: "/volunteer/duties",
            ask: {
              kind: "choice",
              question: "Does one still need someone?",
              choices: [
                { text: "Yes", correct: true, feedback: "If you're free that day, press Help. You can drop out until 48 hours before." },
                { text: "No, everything is taken", correct: true, feedback: "Then have another look in a week or two." },
              ],
            },
          },
        ],
        check: {
          id: "m2-trip",
          question: "You'd like to help on a weekend trip. Where do you say so?",
          choices: [
            { text: "In the monthly form", feedback: "Trips and big events are staffed separately, often months ahead." },
            { text: "Under Volunteer, in Trips & big events", correct: true, feedback: "Right. The Events team then picks the team." },
            { text: "In a message to every OC", feedback: "No need. Volunteer has its own tab for it: Trips & big events." },
          ],
        },
      },
    ],
    troubleshooting: [
      { q: "I don't see a button to claim a slot.", a: "The event has no open slot, or you're already on its team." },
      { q: "Can I change my idea?", a: "While it waits for the Events team you can withdraw it and propose it again." },
    ],
  },
  {
    id: "teamwork",
    number: "03",
    title: "Teamwork Makes MESA Work",
    objective: "Know what happens around an event, and who does what.",
    minutes: 6,
    emoji: "🤝",
    note: {
      text: "You don't need an event of your own here. The pictures show one from the demo. Once you're on a team, there's a checklist for it:",
      href: "/academy/guide#your-event",
      link: "When you have an event",
    },
    parts: [
      {
        id: "responsibilities",
        title: "Who does what",
        purpose: "An event has a small team of its own, and four teams that support every event.",
        steps: [
          "The OC owns the event from its description to the hand-in. Helpers help on the day.",
          "The Events team plans the month. Comms checks the texts and advertises. Finance approves prices and pays people back. HR looks after office hours and internal events.",
          "The event's own team sees a list of steps on its page: what's done, and what comes next.",
        ],
        shot: "event-oc",
        tasks: [],
        check: {
          id: "m3-ask",
          question: "You're helping at an event and wonder where to meet. Where do you ask?",
          choices: [
            { text: "With the Feedback button", feedback: "That goes to IT, and it's for the app. Ask your event team." },
            { text: "In the event's Chat space", correct: true, feedback: "Right. Everyone on the team sees the answer." },
            { text: "In the Academy", feedback: "The Academy explains MESA. Your event team knows your event." },
          ],
        },
      },
      {
        id: "description",
        title: "Before: the description",
        purpose: "Participants decide by the description whether they come. It needs two approvals before it goes out.",
        steps: [
          "The OC writes the text and sets the price.",
          "Comms approves the text, Finance approves the price.",
          "Then MESA posts it to the event's Chat space by itself, and Comms advertises the event.",
        ],
        tasks: [
          {
            id: "read",
            text: "Open any ESN event on the Calendar and read its Description.",
            href: "/calendar",
            ask: {
              kind: "choice",
              question: "Is the text there yet?",
              choices: [
                { text: "Yes", correct: true, feedback: "That's what participants read before they decide." },
                { text: "No, not yet", correct: true, feedback: "Then it's still being written or checked. Another event may have one." },
              ],
            },
          },
        ],
        check: {
          id: "description-who",
          question: "Comms approved the text, but it isn't posted yet. What's probably missing?",
          choices: [
            { text: "Finance's approval of the price", correct: true, feedback: "Right. It takes both, then MESA posts it." },
            { text: "The OC has to post it", feedback: "MESA posts it by itself once both approvals are there." },
            { text: "The day of the event", feedback: "It goes out well before that, once Comms and Finance have both approved." },
          ],
        },
      },
      {
        id: "event-day",
        title: "On the day: the attendance list",
        purpose: "The list of who came counts towards ESN's funding, and it can't be made up for later.",
        steps: [
          "The team shows a QR code. Participants scan it and sign in on their own phones.",
          "Someone has no phone? **Sign in on this device** opens the form on yours.",
          "If the team sells something, it counts the cash box before and after.",
          "At the end the OC signs off the list, and the cash box if there was one.",
        ],
        shot: "attendance",
        tasks: [],
        check: {
          id: "m3-signoff",
          question: "Who signs off the attendance list?",
          choices: [
            { text: "Any helper", feedback: "Helpers can check people in. Signing off is up to the OC." },
            { text: "Finance", feedback: "Finance only checks the cash box afterwards." },
            { text: "The OC", correct: true, feedback: "Right, at the end of the event, with the number of people they counted." },
          ],
        },
      },
      {
        id: "hand-in",
        title: "After: the hand-in",
        purpose: "An event is finished once its hand-in is. The funding, everyone's money and the next team depend on it.",
        steps: [
          "The event's **Hand-in** page shows each step: the attendance list, photos, receipts and the report.",
          "Everyone registers their own receipts and adds their photos.",
          "The OC writes the report and notes for the next team. They'll find those in the **Playbook** of their event.",
        ],
        shot: "handin",
        tasks: [],
        check: {
          id: "m3-handin",
          question: "You helped yesterday and paid for snacks. What's your part of the hand-in?",
          choices: [
            { text: "The event report", feedback: "The OC writes that one." },
            { text: "My own receipt, and any photos I took", correct: true, feedback: "Right. Do it soon, because receipts get lost quickly." },
            { text: "Nothing, the OC does it all", feedback: "The OC can't register your receipts. That part is yours." },
          ],
        },
      },
      {
        id: "drop-out",
        title: "When you can't make it",
        purpose: "Plans change. What counts is that your team knows early enough to find someone else.",
        steps: [
          "On the event's page, press **Drop out** next to your name.",
          "A reason is optional, and only the OC and the Events team see it. Please don't write about your health.",
          "Your place becomes an open slot that any member can take. Help look for someone in the Chat space.",
        ],
        tasks: [],
        note: "You can leave office hours and Stammtisch yourself until 48 hours before. After that, tell HR.",
        check: {
          id: "m3-dropout",
          question: "You got a work shift on the evening you're helping. What do you do?",
          choices: [
            { text: "Drop out in MESA and help find someone else", correct: true, feedback: "Right. The earlier, the easier it is to fill your place." },
            { text: "Nothing, one helper less is fine", feedback: "Then the team is short without knowing it." },
            { text: "Write to the Events team and explain why", feedback: "Drop out in MESA instead: the OC knows at once and your place opens up. You don't have to give a reason." },
          ],
        },
      },
    ],
    troubleshooting: [
      { q: "An event has no Chat space yet.", a: "It's created once the Events team has confirmed that month's teams." },
      { q: "I can't open an event's attendance list or hand-in.", a: "Those are for the event's own OC and helpers. You'll see them once you're on a team." },
    ],
  },
  {
    id: "money",
    number: "04",
    title: "Follow the Money",
    objective: "Know what MESA pays back, and how you get it.",
    minutes: 4,
    emoji: "🧾",
    parts: [
      {
        id: "rules",
        title: "Before you spend",
        purpose: "MESA doesn't always pay back the full amount, so check before you buy.",
        steps: [
          "How much you get depends on the kind of event, what you bought, and whether you're OC or helper.",
          "On a weekend trip, ask Finance before you buy tickets that aren't in the trip's approved budget.",
          "Keep the paper receipt. Finance needs the original, and a photo isn't enough.",
        ],
        calculator: true,
        // Its question comes from the rules in force (lib/academy/ticket.ts).
        tasks: [{ id: "calc", text: "Try the calculator in this part.", spot: '[data-testid="receipt-result"]' }],
        check: {
          id: "m4-photo",
          question: "You lost the paper receipt but have a photo of it. Is that enough?",
          choices: [
            { text: "Yes, I upload the photo", feedback: "MESA doesn't take photos of receipts. Finance needs the original." },
            { text: "No, Finance needs the original", correct: true, feedback: "Right. If it's gone, ask Finance what's possible." },
            { text: "Yes, if the amount is small", feedback: "The amount makes no difference. Finance needs the original." },
          ],
        },
      },
      {
        id: "register",
        title: "Get your money back",
        purpose: "Two things are up to you: register the receipt in MESA, and hand in the paper.",
        steps: [
          "Bought for an event? Register it on that event's **Hand-in** page. Anything else goes under **Expenses** → **Expense not for an event**.",
          "Add your **Payout details** once: IBAN or PayPal.",
          `Then the paper receipt: ${ACADEMY_CONFIG.receiptDropOff ?? "ask Finance where to hand it in"}.`,
          "**Expenses** shows where it stands: **Registered**, **Paper receipt received**, **Checked**, **Paid**.",
        ],
        shot: "expenses",
        tasks: [
          {
            id: "find-general",
            text: "Open Expenses.",
            href: "/me/reimbursements",
            spot: '[data-testid="general-receipt-open"]',
            ask: {
              kind: "choice",
              question: "You bought pens for the office. Where do you register the receipt?",
              choices: [
                { text: "On an event's Hand-in page", feedback: "That's for what you buy for an event. Pens for the office belong to none." },
                { text: "Under Expense not for an event", correct: true, feedback: "Right. Your payout details go further down on the same page." },
                { text: "I send Finance a photo", feedback: "Finance needs the paper receipt, and you register it here yourself." },
              ],
            },
          },
        ],
        check: {
          id: "follow-turn",
          question: "You registered a receipt three weeks ago and it still says Registered. What's missing?",
          choices: [
            { text: "Finance is still checking it", feedback: "They can't start yet. They don't have your paper receipt." },
            { text: "The paper receipt", correct: true, feedback: "Right. Once Finance has it, they check it and pay it with the next monthly payout." },
            { text: "I have to register it again", feedback: "Once is enough. The paper receipt is still missing." },
          ],
        },
      },
    ],
    troubleshooting: [
      { q: "MESA suggests less than I paid.", a: "The rules set a share or a maximum for some expenses. Finance confirms the final amount." },
      { q: "I registered a receipt by mistake.", a: "You can withdraw it yourself until Finance has the paper receipt. After that, ask Finance." },
    ],
  },
  {
    id: "community",
    number: "05",
    title: "Make MESA Better",
    objective: "Know how to thank people, and how to tell us what to improve.",
    minutes: 3,
    emoji: "💜",
    parts: [
      {
        id: "sugar",
        title: "Pass some sugar on",
        purpose: "Sugar is MESA's thank-you note. Everyone here volunteers, so it means a lot.",
        steps: [
          "**Sugar** → **Thank someone**: pick a member or a whole team, and write what they did.",
          "It can be public or private, and signed or anonymous. The line below your choice says who will see it.",
        ],
        shot: "sugar-new",
        tasks: [
          {
            id: "look",
            text: "Open Sugar, press Thank someone and switch to private. Then close the form again.",
            href: "/sugar",
            ask: {
              kind: "choice",
              question: "Who sees a private note?",
              choices: [
                { text: "Everyone on the board", feedback: "That's a public note." },
                { text: "Only the person or team you thank", correct: true, feedback: "Right. The line below your choice always says who sees it." },
                { text: "You and the Events team", feedback: "No team reads along. Look at the line below your choice." },
              ],
            },
          },
        ],
        forReal: { text: "Someone comes to mind? Send them a note.", href: "/sugar/new" },
        check: {
          id: "m5-anon",
          question: "You send a public note without your name. What happens?",
          choices: [
            { text: "It shows on their board straight away", feedback: "Signed notes do. Anonymous ones need the recipient's OK first." },
            { text: "The recipient decides first whether it shows", correct: true, feedback: "Right. Anonymous public notes wait for their OK." },
            { text: "That isn't possible", feedback: "It is. It just waits for the recipient's OK first." },
          ],
        },
      },
      {
        id: "feedback",
        title: "Tell us what to improve",
        purpose: "IT can only fix what they hear about. You don't need to know why something is broken.",
        steps: [
          "**Feedback** in the header opens a short form, on every page.",
          "Pick **Idea or wish** or **Something's not working**, and say what you tried. It goes to IT with the page you were on.",
        ],
        tasks: [
          {
            id: "fb",
            text: "Press Feedback at the top of this page. Then close the form again.",
            spot: '[data-testid="app-feedback-button"]',
            ask: {
              kind: "choice",
              question: "What does it ask you first?",
              choices: [
                { text: "Whether it's an idea or something isn't working", correct: true, feedback: "Right. Then you say it in your own words." },
                { text: "Which team should fix it", feedback: "You don't need to know that. It always goes to IT." },
                { text: "How urgent it is", feedback: "It doesn't ask that. Have another look at the top of the form." },
              ],
            },
          },
        ],
        check: {
          id: "m5-where",
          question: "You'd like MESA to show events on a map. Where does that go?",
          choices: [
            { text: "To Ideas", feedback: "Ideas is for events. Wishes for the app go through Feedback." },
            { text: "To the Feedback button", correct: true, feedback: "Right. Ideas is for events, Feedback is for the app." },
            { text: "Into a sugar note to IT", feedback: "They'd enjoy one, but wishes for the app go through Feedback." },
          ],
        },
      },
    ],
    troubleshooting: [{ q: "Can I find out who wrote an anonymous note?", a: "No. Only HR can see it, and only if the note is reported." }],
  },
];

export function mission(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function nextMission(id: MissionId): Mission | undefined {
  return MISSIONS[MISSIONS.findIndex((m) => m.id === id) + 1];
}

/** What counts in a part, as progress ids: its tasks ("events:idea:inspire") and its question ("events:m2-idea"). */
export function partItems(m: Mission, partId: string): string[] {
  const p = m.parts.find((x) => x.id === partId)!;
  return [...p.tasks.map((t) => `${m.id}:${p.id}:${t.id}`), `${m.id}:${p.check.id}`];
}

/** Everything that counts for a mission. */
export function missionItems(m: Mission): string[] {
  return m.parts.flatMap((p) => partItems(m, p.id));
}
