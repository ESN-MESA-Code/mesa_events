// MESA Academy's five missions, in the order of an event's life (round
// 2026-12-26): basecamp for orientation, then idea → month and volunteer form →
// roster (02), description → event day → hand-in (03), money (04), thanks and
// feedback (05). Every button name, page and rule here was
// checked against the app (docs/academy/DISCOVERY.md); when the app changes,
// change this file and retake the screenshots (scripts/academy-screenshots.mjs).
// **bold** is the only markup.
import { scenarioKey, scenariosOf } from "./scenarios";
import type { Mission, MissionId } from "./types";

export const MISSIONS: Mission[] = [
  {
    id: "basecamp",
    number: "01",
    title: "Your Basecamp",
    tagline: "Read your Home, know who you are in MESA, know how MESA tells you things.",
    objective: "Understand Home and find what matters to you: your to-dos, your events and the news.",
    minutes: 9,
    badge: { name: "Basecamp", emoji: "🏕️", meaning: "You know where to start in MESA and how its news reaches you." },
    briefing:
      "Every mission starts at basecamp. In MESA that is **Home**: one page that answers “what's next for me?”. Learn to read it and you will never wonder where to start.",
    goals: ["Know what your first start set up – and your roles", "Read the three figures and Your priorities on Home", "Know where MESA's news reaches you – in MESA and in Google Chat"],
    concepts: [
      { term: "Home", text: "Your personal start page. It lists only what concerns you: what needs you, open slots, your next events." },
      { term: "Your priorities", text: "Everything that waits for you, most urgent first – a form to fill in, a receipt to hand in, a step for your event." },
      { term: "Badges", text: "A small number next to Volunteer or Sugar in the navigation: something there waits for you." },
      { term: "Google Chat", text: "MESA writes to you there: each event's Chat space, and direct messages from MESA. There is no separate inbox in MESA." },
    ],
    workflows: [
      {
        id: "sign-in",
        title: "You're in: what your first start set up",
        purpose: "You're reading this, so you've already signed in – with your ESN MESA Google account, no extra password. Here is what that first start set up, and how to get back in next time.",
        steps: [
          "**Signing in** is always the same: open MESA → **Sign in with Google** with your @esnmesa.org account – also on your phone.",
          "On your first start you accepted the **Confidentiality** rules: members' names and event details stay inside ESN MESA.",
          "If MESA asked **How visible do you want to be?**, you chose thank-you notes to or from you may appear on the website. Change it any time under your initials (top right) → **Profile & visibility**.",
          "Last, MESA asked **Where do you want to start?** – here in the Academy, or straight in the app. The Academy stays in the menu behind your initials.",
          "Your **roles** (for example Events team) are shown in the menu behind your initials. They come from the Google groups you are in and decide which team pages you see.",
        ],
        practice: {
          mode: "explore",
          scenario: "It's your first week in ESN MESA. Check that MESA knows who you are.",
          tasks: [
            { id: "roles", text: "Open the menu behind your initials (top right): which roles does it show?" },
            { id: "profile", text: "In the same menu, find Profile & visibility.", href: "/profile" },
          ],
        },
        result: "From now on MESA opens on Home. If a role is missing or wrong, it's a Google group question – tell IT (Quick Reference → Where to find help).",
        tip: "On a phone, add a shortcut to MESA to your home screen from the browser's menu.",
      },
      {
        id: "read-home",
        title: "Read your Home in 30 seconds",
        purpose: "Home gathers what needs you from every corner of MESA, so you don't have to check each page.",
        steps: [
          "**The greeting** shows your very next event (“Next: …”).",
          "**Three figures**: Your to-dos, Open volunteer slots, Your upcoming events. Each shows the most important detail underneath.",
          "**Your priorities**: what waits for you, most urgent first, with a deadline chip and a button that takes you straight there.",
          "**Help wanted**: events, office hours and Stammtisch that still need someone.",
          "**Coming up in MESA**: what's on in the next weeks – ESN events and internal events.",
          "Team members also see **Waiting in your teams**: their team's queues.",
        ],
        shot: "home",
        shotAlt: "home-mobile",
        practice: {
          mode: "explore",
          scenario: "You have two minutes before a lecture. What do you need to know today?",
          tasks: [
            { id: "figures", text: "Read your three figures. How many to-dos do you have?", href: "/" },
            { id: "deadline", text: "Find your next deadline – it is under Your to-dos and on the chip in Your priorities." },
            { id: "upcoming", text: "Find your next upcoming event – or, if you have none yet, the first event in Help wanted." },
          ],
        },
        result: "When Your priorities says “Nothing waiting for you”, you're up to date. Anything you do elsewhere (submit a form, hand in a receipt) disappears from the list by itself.",
        check: {
          id: "home-where",
          question: "Where on Home do you see that the volunteer form is waiting for you?",
          choices: [
            { text: "In Your priorities – with its deadline and a “Fill in the form” button", correct: true, feedback: "Right. The navigation's Volunteer item also shows a badge until you submit." },
            { text: "In Coming up in MESA", feedback: "Coming up lists events, not things for you to do. Look in Your priorities." },
            { text: "Nowhere – you have to check the Volunteer page yourself", feedback: "Home tells you: the form shows in Your priorities while it is open and you haven't answered." },
          ],
        },
      },
      {
        id: "news",
        title: "Know how MESA tells you things",
        purpose: "MESA has no inbox of its own. News reaches you in three places – knowing them means you miss nothing.",
        steps: [
          "**In MESA**: Your priorities on Home, and badges in the navigation (Volunteer: the form waits for your answer; Sugar: new thank-you notes).",
          "**In your event's Google Chat space**: once a month's roster is confirmed, every event gets a space with its OC, helpers and the teams. MESA posts there – the welcome, roster changes, the published description, reminders.",
          "**As a direct message from MESA in Google Chat**: for example reminders, or when someone has written you a thank-you.",
          "**Your own calendar**: the **Calendar** page says how MESA's events get into your Google Calendar or your phone's.",
        ],
        practice: {
          mode: "explore",
          scenario: "You want to be sure you never miss a deadline or a change to your event.",
          tasks: [
            { id: "badges", text: "Look at the navigation: is there a badge next to Volunteer or Sugar? What does it mean?" },
            { id: "chat", text: "Open Google Chat and check that notifications for it are on, on your phone too." },
            { id: "subscribe", text: "Optional: on the Calendar page, find how your events get into your own calendar.", href: "/calendar" },
          ],
          safety: "If MESA gives you a calendar link, it is personal: don't share it.",
        },
        result: "New events, slots you claim and changes appear in your calendar by themselves; Chat tells you what changed and who to talk to.",
        tip: "On a phone, the bottom bar has Home, My events, Calendar and Sugar. **Menu** opens every other page.",
      },
    ],
    checks: [
      {
        id: "m1-inbox",
        question: "Your event's meeting point changed. Where would you expect to hear about it?",
        choices: [
          { text: "In the event's Google Chat space – and on the event page", correct: true, feedback: "Yes. The Chat space is where your event's team talks; MESA posts there too." },
          { text: "In MESA's notification inbox", feedback: "MESA has no inbox. News comes through Home, the badges and Google Chat." },
          { text: "By e-mail", feedback: "Not from MESA – it uses Google Chat for messages." },
        ],
      },
      {
        id: "m1-start",
        question: "You open MESA and don't know what to do first. Where do you look?",
        choices: [
          { text: "Home → Your priorities, most urgent first", correct: true, feedback: "Exactly – Home is your basecamp." },
          { text: "The Calendar", feedback: "The Calendar shows what's on, but not what needs you. Your priorities on Home does." },
          { text: "Ideas", feedback: "Ideas is for proposing events. What needs you is on Home." },
        ],
      },
    ],
    troubleshooting: [
      { q: "A teammate can't sign in.", a: "They need their @esnmesa.org Google account, not a private Gmail. If it still fails, they tell IT (Quick Reference → Where to find help)." },
      { q: "My roles are missing or wrong.", a: "Roles come from the Google groups you are in. Tell IT which team you're in." },
      { q: "I see a page called No access.", a: "That page is for a team (Events, Finance …) you are not in. Your own pages are in the navigation." },
      { q: "My Home is almost empty.", a: "Normal at the start: you have no events yet. Help wanted shows where you can join, and the volunteer form opens once a month." },
    ],
    bonus: { title: "Phone basecamp", text: "Open MESA on your phone, add it to your home screen, and find Expenses through Menu.", href: "/" },
    accomplished: "Basecamp set up. You know where to start and where MESA's news reaches you.",
    card: {
      actions: ["Behind your initials: which roles do you have?", "On Home: read the three figures – how many to-dos?", "Find your next deadline in Your priorities", "Name the three places MESA's news reaches you"],
      bonus: "On a phone: find Expenses through Menu.",
    },
  },
  {
    id: "events",
    number: "02",
    title: "From Idea to Team",
    tagline: "Propose an event, see the month take shape, and join a team.",
    objective: "Follow an event from an idea to its team: propose one, find it on the Calendar, and know the three ways to volunteer.",
    minutes: 19,
    badge: { name: "Explorer", emoji: "🧭", meaning: "You know how an idea becomes an event, and three ways to join its team." },
    briefing:
      "Every event starts as someone's idea. The Events team builds next month from the ideas, the volunteer form asks who wants to help, and the roster says who does. This mission follows that way – up to the day you're on a team.",
    goals: ["Propose an event idea the Events team can say yes to", "Find events on the Calendar and read an event page", "Volunteer three ways: the monthly form, a duty, an open slot"],
    concepts: [
      { term: "Idea", text: "An event proposal. The Events team builds each month's schedule from them. You become the OC of your idea by default." },
      { term: "OC", text: "Organising committee: the member who owns an event – details, description, attendance list, hand-in. Bigger events have co-OCs." },
      { term: "Helper", text: "Helps the OC on the day, for example with check-in." },
      { term: "Volunteer form", text: "Once a month: you say which of next month's events you'd like to OC or help with. MESA then makes the roster." },
      { term: "Roster", text: "Who is OC and helper at which event. Made from the form after its deadline; the Events team checks and confirms it." },
      { term: "Open slot", text: "A place on an event's team that is still free. Any member can claim it." },
      { term: "Duties", text: "Office hours and Stammtisch: you put yourself down directly, without a form." },
    ],
    workflows: [
      {
        id: "idea",
        title: "Propose an event idea",
        purpose: "This is where an event's life begins. Good ideas are specific, doable and fun for internationals.",
        steps: [
          "**Ideas → Propose an idea**. Ideas for next month are due by a date shown on the page; later ideas go to the month after.",
          "**Title**, **Pitch** (“What is it, why would internationals love it, rough costs?”), **Category**, **Type**, **Date**, **OCs needed**, **Helpers needed**.",
          "**Run it with someone?** – name up to five people as co-OC or helper; they're asked first.",
          "No idea yet? **Get inspired** lists earlier events you can **propose again**.",
          "You become the OC of your idea by default. The Events team accepts, moves, merges or rejects it.",
        ],
        shot: "ideas",
        practice: {
          mode: "studio",
          studio: "idea",
          scenario: "You'd love a winter event for the new exchange students.",
          tasks: [
            { id: "inspire", text: "Open Ideas → Get inspired and find a winter event from the past.", href: "/ideas" },
            { id: "pitch", text: "Write your pitch in the idea studio below." },
            { id: "propose", text: "Real, when ready: propose it in Ideas. You can withdraw it while it waits for Events." },
          ],
        },
        result: "Your idea shows under **Your ideas** as **Waiting for Events**. Once accepted it's on next month's schedule and volunteer form – with you as OC.",
      },
      {
        id: "browse",
        title: "The month takes shape: find events",
        purpose: "The Events team turns the ideas into the month's schedule. Before you can join an event, you need to see what's on.",
        steps: [
          "Open **Calendar**. Filters at the top: **Everything**, **ESN events**, **Internal**, **Mine**.",
          "Switch between **Month** and **List**.",
          "On Home, **Coming up in MESA** shows the next weeks at a glance.",
          "Tap an event to open its page.",
        ],
        shot: "calendar",
        practice: {
          mode: "explore",
          scenario: "A friend asks what ESN MESA is doing in the next two weeks.",
          tasks: [
            { id: "filter", text: "Open the Calendar and filter to ESN events.", href: "/calendar" },
            { id: "pick", text: "Pick an event that you'd like to go to or help with, and open it." },
          ],
        },
        result: "You know where everything is listed. With **Mine** you see only the events and duties you are on.",
      },
      {
        id: "event-page",
        title: "Read an event page",
        purpose: "The event page answers every question before you go or help: when, where, how much, who.",
        steps: [
          "At the top: **date, time, place, capacity and price**, and the status – for example Confirmed or Cancelled.",
          "**Tabs**: Overview, Description (the text participants see), Playbook (what earlier runs left for the next team), and for the team Attendance, Cash, Hand-in and Feedback.",
          "**Team**: the OC and the helpers. **Open slots** shows places still free.",
          "**Open the event's Chat space** – where the team talks.",
        ],
        shot: "event-open-slot",
        practice: {
          mode: "explore",
          scenario: "You're thinking of helping at an event. What do you need to know first?",
          tasks: [
            { id: "facts", text: "On the event you picked, find: the date and time, the place, the price, and who is OC." },
            { id: "description", text: "Open the Description tab. Is the description written yet? What should you bring?" },
            { id: "slots", text: "Does it have open slots? For OC or for helpers?" },
          ],
        },
        result: "If the event still needs someone, the page shows **Open slots** with a button to claim one (Part 5).",
        check: {
          id: "event-facts",
          question: "Which of these is NOT on an event's page?",
          choices: [
            { text: "Who the OC and helpers are", feedback: "It is – under Team." },
            { text: "The price", feedback: "It is – next to date, place and capacity at the top." },
            { text: "The phone numbers of the team", correct: true, feedback: "Right – MESA doesn't list phone numbers. The team talks in the event's Chat space." },
          ],
        },
      },
      {
        id: "form",
        title: "Fill in the monthly volunteer form",
        purpose: "Most events get their team from the volunteer form. Answer it every month to be considered.",
        steps: [
          "When the form is open, Home shows it in **Your priorities** and Volunteer has a badge.",
          "**Volunteer → ESN events**: for each event, say how keen you are to be **OC** and to be a **helper** – from **No** to **Top choice**.",
          "Say **how many events** you can do this month, and how many of them as OC.",
          "**Submit my answers**. You submit once: afterwards your answers are locked. (The Events team can clear them if you really must change something.)",
          "After the deadline MESA makes the roster; the Events team checks and confirms it. Your events then show on **My events**.",
        ],
        shot: "volunteer",
        practice: {
          mode: "real",
          scenario: "The form for next month is open. You can do two events, one of them as OC.",
          tasks: [
            { id: "open-form", text: "Open Volunteer and read the month's events and the deadline.", href: "/volunteer" },
            { id: "how-made", text: "Open “How the roster is made” under the form and read it." },
            { id: "submit", text: "Real, when you're ready: give your answers and submit. Can't help this month? Submit without picking – you're listed as unavailable." },
          ],
          safety: "Submitting is final for the month. Take your time – nobody else sees your answers before the deadline.",
        },
        result: "After the deadline you get your events (at most as many as you said). Each one appears on **My events** with your next step, and you're added to its Chat space when the roster is confirmed.",
        tip: "Keep “Top choice” for real favourites: answers count relative to each other – if everything is top, nothing stands out.",
        phone: "Volunteer is behind **Menu** in the tab bar. Menu shows a dot while something waits for your answer.",
      },
      {
        id: "claim",
        title: "The roster – and claiming an open slot",
        purpose: "The confirmed roster says who runs which event. Missed the form, or an event lost a helper? Any member can claim a free place.",
        steps: [
          "Once the Events team confirms the **roster**, your events are on **My events**. It can also place someone who didn't answer the form.",
          "Find events that need someone in **Help wanted** on Home, or on the Calendar.",
          "On the event page, **Open slots** shows **Claim the OC slot** or **Claim a helper slot**.",
          "MESA asks you to confirm (“Help at …?”). After **Yes, I'll help** the OC is told and you're added to the event's Chat space.",
          "Big events and trips are different: under **Volunteer → Trips & big events** you say **I'd like to help**, and the Events team picks the team.",
        ],
        shot: "event-open-slot",
        practice: {
          mode: "explore",
          scenario: "Help wanted shows an event next week that needs one more helper.",
          tasks: [
            { id: "claim-find", text: "Open Help wanted on Home and open an event that needs a helper.", href: "/" },
            { id: "claim-dialog", text: "Press Claim a helper slot and read the confirmation. Then press Cancel – unless you really want to help." },
          ],
          safety: "Only confirm if you mean it: the OC is told at once. Can't make it after all? Drop out on the event page – see Mission 03.",
        },
        result: "The event is on **My events** with your next step. You'll find the team, the meeting point and news in its Chat space.",
      },
      {
        id: "duties",
        title: "Take an office hour or Stammtisch duty",
        purpose: "Office hours and Stammtisch need an OC and helpers every week. No form – you put yourself down directly.",
        steps: [
          "**Volunteer → Office hours & Stammtisch** lists the coming dates with the people on them.",
          "**Help** takes an open place; **Full** means nothing is free.",
          "Changed your mind? **Drop out** – up to 48 hours before.",
        ],
        shot: "duties",
        practice: {
          mode: "real",
          scenario: "You have a free afternoon in two weeks and want to meet people.",
          tasks: [
            { id: "duty-find", text: "Open Office hours & Stammtisch and find a date with a free place.", href: "/volunteer/duties" },
            { id: "duty-take", text: "Real, if you mean it: take it with Help." },
          ],
          safety: "Taking a duty is real. You can drop out yourself up to 48 hours before; after that, talk to the OC.",
        },
        result: "The duty appears on **My events** and in your calendar feed.",
        phone: "**Menu** → Volunteer → Office hours & Stammtisch.",
      },
    ],
    checks: [
      {
        id: "m2-form",
        question: "You submitted the volunteer form and want to change one answer. What happens?",
        choices: [
          { text: "Your answers are locked – ask the Events team if you really must change them", correct: true, feedback: "Right. You submit once; the Events team can clear a response so you can answer again." },
          { text: "You can edit it until the deadline", feedback: "Not in MESA: answers are locked once you submit." },
          { text: "You fill in the form a second time", feedback: "Each volunteer submits once per month." },
        ],
      },
      {
        id: "m2-trip",
        question: "You want to help with a weekend trip. How?",
        choices: [
          { text: "Volunteer → Trips & big events → I'd like to help", correct: true, feedback: "Yes – trips and big events are staffed by hand by the Events team." },
          { text: "Claim a helper slot on the monthly form", feedback: "Big events have their own track: Trips & big events." },
          { text: "Write the OC a sugar note", feedback: "Sugar is for thank-yous. Use Trips & big events." },
        ],
      },
    ],
    troubleshooting: [
      { q: "My idea disappeared.", a: "Check Your ideas: accepted ideas move into the month's schedule; ideas that didn't make it say “Not this time”, with the Events team's note." },
      { q: "Can I edit my idea?", a: "You can add people or withdraw it while it waits for Events; for bigger changes, withdraw and propose again." },
      { q: "The volunteer form is not there.", a: "It is only open for a few days each month. Home and the Calendar show when the next one opens." },
      { q: "I don't see Claim buttons.", a: "The event has no open slot, or you're already on its team." },
      { q: "I submitted by mistake.", a: "Ask the Events team in Chat to clear your response; then you can answer again." },
    ],
    bonus: { title: "Mine only", text: "On the Calendar, switch to Mine: the events and duties you are on.", href: "/calendar" },
    accomplished: "Explorer badge earned. You know how an idea becomes an event with a team – and three ways in.",
    card: {
      actions: ["Ideas: write a three-line pitch – what, why, rough costs", "Calendar → ESN events: pick an event. On its page: date, place, price, OC – and open slots?", "Volunteer: find the month's deadline and the three tabs", "Help wanted: open the Claim dialog – then Cancel"],
      bonus: "Find a duty (office hour or Stammtisch) with a free place.",
    },
  },
  {
    id: "teamwork",
    number: "03",
    title: "Teamwork Makes MESA Work",
    tagline: "Your event team, the description, the event day, and the hand-in afterwards.",
    objective: "Know who's on your team, what each role does on the day and after it – and what to do when plans change.",
    minutes: 27,
    badge: { name: "Teammate", emoji: "🤝", meaning: "You know your team, the description, the event day, the hand-in, the Playbook – and how to drop out the right way." },
    briefing:
      "No event happens alone. For each event MESA puts a team together – OC, helpers and a Google Chat space – and shows everyone what's next. This mission goes with one team: from the description to the event day and the hand-in.",
    goals: [
      "Find your event team and its Chat space",
      "Know what the OC and the helpers are responsible for",
      "Know how the description and the price get approved",
      "Drop out the right way when you can't make it",
      "Run the event day: the attendance list and the cash box",
      "Close the event: the hand-in and the participants' feedback",
      "Learn from the last run, and leave notes for the next one: the Playbook",
    ],
    concepts: [
      { term: "Event team", text: "The OC and helpers of one event. In its Chat space the Events, Comms, HR and Board teams are there too." },
      { term: "Chat space", text: "A Google Chat space per event, created when the month's roster is confirmed. Members are added and removed by MESA." },
      { term: "Next step", text: "One line on My events and Home that says what you need to do next for each event." },
      { term: "Description", text: "The text participants read about the event. The OC writes it, Comms approves it, and Finance approves the price." },
      { term: "Attendance list", text: "Participants sign in on their phones from a QR code; the OC signs the list off with a headcount. It counts for ESN's funding." },
      { term: "Cash box", text: "When the team sells something on the day (ESNcards, drinks), it counts the box before and after; the OC signs it off, Finance checks it." },
      { term: "Hand-in", text: "Everything after the event, on the event's Hand-in tab: attendance list, photos, report, receipts." },
      { term: "Playbook", text: "The event's tab for the next team: the last run's lessons, a prep list and materials; after the event its own debrief from the hand-in." },
      { term: "Team pages", text: "Events, Comms, Finance, HR and the Board have their own pages under Team. Ordinary members don't need them." },
    ],
    workflows: [
      {
        id: "my-team",
        title: "Find your events and your team",
        purpose: "Before an event, you need to know who you're working with and what's next.",
        steps: [
          "**My events** lists everything where you are OC or helper – events, office hours and Stammtisch – grouped by when: Today, Coming up, and what's already done.",
          "Each row shows your role, the time, and your **next step** in one line.",
          "Open the event: **Team** lists the OC and helpers; **Open the event's Chat space** takes you to its Google Chat.",
        ],
        shot: "my-events",
        practice: {
          mode: "explore",
          scenario: "You're on an event next week and want to say hi to the team.",
          tasks: [
            { id: "my-events", text: "Open My events. What is your next step for your next event?", href: "/me" },
            { id: "team", text: "Open an event and find its OC under Team. (No events yet? Open any event from the Calendar.)" },
            { id: "space", text: "If you're on its team: open its Chat space and read MESA's welcome message there." },
          ],
        },
        result: "You know who to ask. Questions about the event go to its Chat space, so the whole team sees them.",
      },
      {
        id: "responsibilities",
        title: "Who does what – and the event's status",
        purpose: "Every event moves through the same steps. The Overview shows which are done, so the team never has to ask.",
        steps: [
          "**OC**: owns the event – details, the description, the attendance list, the hand-in (photos, report, receipts). Decides if an under-staffed event still runs.",
          "**Helper**: helps on the day, for example checking people in; registers own receipts.",
          "**Events team**: plans the month and the roster. **Comms**: reviews and publishes descriptions. **Finance**: budgets and reimbursements.",
          "On the event's **Overview**, **Status** lists the steps **Before**, **On the day** and **After** – each links to where it's done.",
        ],
        shot: "event-oc",
        practice: {
          mode: "explore",
          scenario: "You're a helper. The OC asks in Chat: “Is everything ready for Saturday?”",
          tasks: [
            { id: "status", text: "On an event's Overview, read Status: how many steps are done, and what's next?" },
            { id: "roles", text: "Say in one sentence what the OC does and what a helper does." },
          ],
        },
        result: "When a step is done (for example the description is published), Status and the next step update for everyone on the team.",
      },
      {
        id: "description",
        title: "The description: what participants read",
        purpose: "Before the event can be advertised, its text and its price have to be ready. The OC writes them; Comms and Finance say yes.",
        steps: [
          "The OC opens the event → **Description**, starts from a previous event or an empty description, and works through the stages. It **saves as you type**; the **Preview** shows the post.",
          "There's **one description deadline per month** for every event – Home and My events show it.",
          "The OC also sets the **price** and the event's costs (the **Pricing** stage): **Finance** approves them.",
          "**Submit for Comms review**: **Comms** approves the text, or sends it back with a comment on the same page.",
          "Once both said yes, MESA posts the description to the event's Chat space by itself, and Comms sets up the pretix page and the advertising.",
        ],
        practice: {
          mode: "studio",
          studio: "description",
          scenario: "Your bowling night needs its text by the 20th. The draft below still has gaps.",
          tasks: [
            { id: "draft", text: "In the description studio below: find what the checks still miss, and fix it." },
            { id: "read", text: "Open an event's Description tab: is it written, in review or published?", href: "/calendar" },
          ],
        },
        result: "Status on the event's Overview shows how far the description and the price are. Participants read the published text.",
        check: {
          id: "description-who",
          question: "The description is approved by Comms, but it isn't posted yet. What can still be missing?",
          choices: [
            { text: "A message from the OC in the Chat space", feedback: "MESA posts it by itself – nobody has to copy it." },
            { text: "Finance's approval of the price", correct: true, feedback: "Right. The text needs Comms' yes, the price needs Finance's – then MESA posts it." },
            { text: "The board's upload to ESN Activities", feedback: "That comes later. The post waits for Comms and for Finance." },
          ],
        },
        tip: "Running an event yourself? The Organizer path goes through it in detail.",
      },
      {
        id: "drop-out",
        title: "When you can't make it",
        purpose: "Plans change – what matters is that the team knows in time and the place can be filled.",
        steps: [
          "On the event's page, next to your name: **Drop out** → optional reason → **Drop out as helper** (or OC).",
          "Only the OC and the Events team see the reason. Please no health details – “can't make it” is enough.",
          "Your place becomes an **open slot** that every member sees; the OC is told. Help find a replacement in the Chat space.",
          "The other way round: if the event gets a new date, MESA tells the team in the Chat space, so you can check whether you still can.",
          "For office hours and Stammtisch: **Drop out** on Volunteer → Office hours & Stammtisch, up to 48 hours before.",
        ],
        practice: {
          mode: "explore",
          scenario: "You're a helper at a quiz night on Thursday and just got a shift at work.",
          tasks: [
            { id: "dropout-where", text: "Find where you'd drop out: the event page, next to your name under Team." },
            { id: "dropout-msg", text: "Write (for yourself) the message you'd post in the Chat space to help find a replacement." },
          ],
          safety: "Don't press Drop out as helper while practising – it is real and immediate. To get back on, you'd have to claim the open slot again.",
        },
        result: "The OC sees an open slot, the Chat space is told, and anyone can claim it.",
        tip: "The earlier, the better: an open slot a week ahead is easy to fill, one the night before is not.",
      },
      {
        id: "event-day",
        title: "On the day: attendance list and cash box",
        purpose: "The attendance list counts for ESN's funding, and the cash box keeps the money right. Both are done on the day – nobody can do them afterwards.",
        steps: [
          "Event → **Attendance**: show the **Attendance QR code** (**Show QR full screen**). Participants scan it and sign in on their phones: name, nationality, university, exchange programme, ESNcard – **for our funding**.",
          "No phone? **Sign in on this device** opens the form on your phone and clears it after each person. **Participants** lists who's in; Finance sees only the counts, not the names.",
          "Selling ESNcards or drinks? Event → **Cash**: **Start the cash box** → **1 · Count the box at the start** → **2 · Running** (cards sold, what was sold) → **3 · Count the box at the end** → **4 · Check and sign off**. The OC signs it off; Finance checks it.",
          "Event over? The OC enters **How many people did you count at the event?** and presses **Sign off & close sign-ins** (before the planned end, **Sign off now** opens that box). Otherwise the list closes 24 hours after the start.",
        ],
        shot: "attendance",
        shotAlt: "cash",
        shotAltCaption: "The Cash tab: the cash box, step by step",
        practice: {
          mode: "explore",
          scenario: "You're helping at a language café tonight. The OC asks you to do the check-in while they start the cash box.",
          tasks: [
            { id: "attendance-tab", text: "Open an event you're on and find its Attendance tab. Who may see the names after the sign-off?", href: "/me" },
            { id: "cash-steps", text: "Name the four steps of the cash box – and who signs it off." },
            { id: "no-phone", text: "A participant has no phone. What do you do?" },
          ],
          safety: "On the live MESA, don't start a cash box or sign off a list for practice – both are real. In the workshop you do it on the practice site.",
        },
        result: "The signed-off list shows the headcount and feeds the event report; the signed-off cash box goes to Finance for checking.",
        tip: "Ask participants to sign in as they arrive, not at the end – people leave early.",
      },
      {
        id: "hand-in",
        title: "After the event: the hand-in and the feedback",
        purpose: "An event is finished when its hand-in is: it gets ESN's funding, the next OC learns from it, and the team gets its money back.",
        steps: [
          "Event → **Hand-in**: a bar with each step and where it stands. It opens on the event's day.",
          "**Attendance list** signed off · **Photos in Drive** (the event's folder – or **No photos taken…**) · **Who was missing?** (only if someone of the team wasn't there) · **Receipts** (everyone their own, then the paper receipt to Finance) · last **Report & debrief** (by the OC).",
          "**Report & debrief**: were the goals reached, **What went well?** (shown publicly on ESN Activities), **What went wrong or could be better?**, whether people with accessibility needs took part – no names or health details – and, for the next team, **Would you run it again?** and **What should the next team do differently?**",
          "**Feedback** (OC): **Copy message** and post it in the event's WhatsApp group the day after – one link for every event, participants see the events they checked in to. The ratings show from 3 responses; participants' thank-yous wait for the OC's OK.",
          "For ESN events, Comms and the board then upload it to **ESN Activities** – the last step on the bar.",
        ],
        shot: "handin",
        practice: {
          mode: "explore",
          scenario: "Your event was last night. The OC asks in Chat: “What's still missing for the hand-in?”",
          tasks: [
            { id: "handin-tab", text: "Open an event that's done (My events) and its Hand-in tab: which steps are done?", href: "/me" },
            { id: "report-public", text: "Which sentence of the event report is shown publicly?" },
            { id: "helper-part", text: "As a helper: which two hand-in steps can be yours? (Photos, your own receipts.)" },
          ],
        },
        result: "When every step is done, the hand-in bar is full; Status on the Overview shows the event as handed in.",
        tip: "Do it the same evening or the next day – receipts and photos get lost fast.",
      },
      {
        id: "playbook",
        title: "For the next team: the Playbook",
        purpose: "Most events run again. The Playbook tab passes on what one team learned to the next – so nobody books the room too late twice.",
        steps: [
          "Event → **Playbook**. Which runs belong together: the event's series, or else the same name.",
          "**Before the event**: **Lessons from the last run** on top – Do this next time, What went wrong, What went well, the prep work, the materials, team size, contacts and money. Then this run's **Prep work** (each step with how long before the event it starts, turned into a date) and **Materials** – tick them as you go. **Take over the lists** copies the last run's lists, nothing ticked. The Overview shows “This event ran before” with a link.",
          "**After the event**: **This run in numbers** (from what MESA knows) and this run's debrief – the OC writes it with the report, the hand-in's last step **Report & debrief**. Fix the prep list and materials for next time, then **Save the lists**.",
          "The event's team and the Events team write the lists; everyone who can open the event reads them and the debrief. No participant names.",
          "**Drive folder** (button at the top of the event): one per event, with the description and an info Doc that MESA keeps in it (change them in MESA: what is typed into those Docs is replaced). Put your own material next to them, so the next team finds it.",
          "On the Overview, Status lists **Report & debrief** last under After.",
        ],
        shot: "playbook",
        practice: {
          mode: "explore",
          scenario: "You're OC of a board game night that ran last semester too. What did that team learn?",
          tasks: [
            { id: "playbook-tab", text: "Open an event on the Calendar and its Playbook tab. Did an earlier run leave notes?", href: "/calendar" },
            { id: "playbook-before", text: "Before the event: find the button that turns the last run's lists into this run's checklist." },
            { id: "playbook-after", text: "After the event: find where the debrief is written (Hand-in → Report & debrief)." },
          ],
          safety: "On the live MESA, only write in the Playbook of an event you're on – it's saved for the next team. In the workshop you can try it on the practice site.",
        },
        result: "The next team finds your notes on its Playbook tab and its Overview – and starts with your prep list instead of an empty page.",
        tip: "Write the debrief the same evening or the next day, while you still remember what went wrong.",
      },
    ],
    checks: [
      {
        id: "m3-signoff",
        question: "Who signs off the attendance list and the cash box?",
        choices: [
          { text: "The OC – at the end of the event", correct: true, feedback: "Right. Helpers can count and check people in; the OC signs off." },
          { text: "Finance, the week after", feedback: "Finance checks the cash box after the OC's sign-off – the sign-off is the OC's, on the day." },
          { text: "Nobody – MESA does it by itself", feedback: "Only if nobody does: the list closes 24 hours after the start, without a headcount." },
        ],
      },
      {
        id: "m3-handin",
        question: "Which of these is NOT part of an event's hand-in?",
        choices: [
          { text: "Writing the event's description", correct: true, feedback: "Yes – the description comes before the event. The hand-in is attendance, photos, report and receipts." },
          { text: "The event report", feedback: "That one is part of it: the OC writes it on the Hand-in tab." },
          { text: "Photos in Drive (or “No photos taken”)", feedback: "That one is part of it too." },
        ],
      },
      {
        id: "m3-playbook",
        question: "Where does the next OC of the same event find what your team learned?",
        choices: [
          { text: "On the event's Playbook tab", correct: true, feedback: "Right – before their event, the last run's lessons are on top, and the Overview points there." },
          { text: "Only in the old event's Hand-in tab", feedback: "That's where the OC writes the debrief, with the report – but the next team reads it on the Playbook of its own event." },
          { text: "In the old event's Chat space", feedback: "The next team isn't in that space. MESA shows the notes on the Playbook tab of the new run." },
        ],
      },
      {
        id: "m3-dropout",
        question: "You can't make it to an event where you're helping. What's the right move?",
        choices: [
          { text: "Drop out on the event page and help find a replacement in its Chat space", correct: true, feedback: "Yes – the slot opens for everyone and the OC is told." },
          { text: "Just don't show up", feedback: "The team would be short without knowing. Drop out so the slot can be filled." },
          { text: "Write the Events team an e-mail with your medical reason", feedback: "Drop out in MESA instead; “can't make it” is enough – no health details." },
        ],
      },
      {
        id: "m3-chat",
        question: "When does an event's Chat space appear?",
        choices: [
          { text: "When the month's roster is confirmed", correct: true, feedback: "Right. My events says so until then." },
          { text: "When you propose the idea", feedback: "Too early – the team isn't known yet." },
          { text: "On the day of the event", feedback: "Earlier: when the roster is confirmed, so the team can plan." },
        ],
      },
    ],
    troubleshooting: [
      { q: "My event has no Chat space link.", a: "The space is created when the month's roster is confirmed. Until then My events says so." },
      { q: "I'm not in the Chat space although I'm on the team.", a: "MESA adds you shortly after you join the team. If not, tell the OC or the Events team." },
      { q: "I don't see the Cash or Feedback tab.", a: "Cash is for the event's team, Events, Finance and the board; Feedback for the OC and the board, once the event has started." },
      { q: "The Playbook says there are no notes from an earlier run.", a: "Either the event is new, or its earlier runs left no playbook. Runs belong together by series, or else by name – the Events team can give an event its series under Team → Events → Series." },
      { q: "The Hand-in tab says it opens later.", a: "It opens on the event's day – receipts and photos only make sense from then on." },
      { q: "Where are the tasks of my team?", a: "Per event: Status on the Overview and the next step on My events. Teams with a position have their own pages under Team." },
    ],
    bonus: { title: "Team spirit", text: "Find the Sugar team boards: on Sugar, the To field accepts a whole team, not only a person.", href: "/sugar/new" },
    accomplished: "Teammate badge earned. You know your team, and how it takes an event from the description to the hand-in.",
    card: {
      actions: ["My events: what's your next step?", "Open an event: who is OC? Where is the Chat space link?", "Description tab: is it written? Who approves it?", "Attendance and Cash tabs: what happens on the day?", "Hand-in tab: which steps close an event?", "Playbook tab: what did the last run leave for you?", "Find where you'd drop out – don't press it"],
      bonus: "Explain OC vs helper in one sentence each – before, on the day and after.",
    },
  },
  {
    id: "money",
    number: "04",
    title: "Follow the Money",
    tagline: "Spend, register, hand in, get paid back.",
    objective: "Know what MESA pays back, how to register a receipt, and how to follow it until it's paid.",
    minutes: 12,
    badge: { name: "Treasurer's friend", emoji: "🧾", meaning: "You know how to get back every euro you spend for MESA." },
    briefing:
      "Volunteers sometimes pay for tickets, snacks or decorations. MESA pays you back – if the paper trail is right. This mission takes one receipt all the way from the shop to your bank account.",
    goals: ["Know the rules before you spend", "Register a receipt – for an event, or outside one", "Hand in the paper receipt and follow the claim until it's paid"],
    concepts: [
      { term: "Receipt", text: "What you register in MESA: what for, amount, shop, date." },
      { term: "Paper receipt (Beleg)", text: "The paper slip from the shop. German law requires the original – MESA never stores photos of it. Hand it to Finance." },
      { term: "Claim", text: "Your request to be paid back for one receipt. Its status shows on Expenses." },
      { term: "Payout details", text: "Your IBAN or PayPal, entered once. Finance pays all your claims to it." },
    ],
    workflows: [
      {
        id: "rules",
        title: "Before you spend: know the rules",
        purpose: "What MESA pays back depends on the event type and your role. Check before you buy – not after.",
        steps: [
          "The rules depend on the **event type** (standard, special, day trip, weekend trip), the **kind of expense** and whether you are **OC or helper**.",
          "Example: a ticket at a standard event – OC 100 % up to €16, helper 50 % up to €8.",
          "Weekend trips: **further expenses** (attractions, museums) need **Finance's pre-approval before you buy**.",
          "**Keep the paper receipt.** No paper receipt, no money back.",
        ],
        practice: {
          mode: "studio",
          studio: "receipt",
          scenario: "You helped at the Bouldering Session (a standard event) and paid €14.50 entry. How much do you get back?",
          tasks: [{ id: "calc", text: "Work it out in the receipt studio below, then try a weekend trip." }],
        },
        result: "You know the amount before you register it. Finance confirms or adjusts it when checking.",
      },
      {
        id: "register",
        title: "Register a receipt",
        purpose: "Registering tells Finance what to expect and starts your claim.",
        steps: [
          "**For an event**: open the event → **Hand-in** tab → **Receipts** → **Register a receipt**.",
          "Fill in **What for**, **Amount paid (€)**, **Paid to (shop, venue)**, **Date of purchase** and an optional **Note**. MESA shows the **suggested reimbursement**.",
          "**Register receipt**.",
          "**Not for an event** (pens for the office, a projector cable): **Expenses → Expense not for an event**, with **What for** explaining why.",
          "First time? Add your **Payout details** (IBAN or PayPal) – once, for all claims.",
        ],
        shot: "hand-in-receipts",
        practice: {
          mode: "explore",
          scenario: "You bought snacks for your event. Where do you register them?",
          tasks: [
            { id: "find-handin", text: "Open one of your events → Hand-in → Receipts. (No event yet? Look at the screenshot.)" },
            { id: "find-general", text: "Open Expenses and find Expense not for an event and Payout details.", href: "/me/reimbursements" },
          ],
          safety: "Only register real receipts. Registered one by mistake? **Withdraw** it yourself (event receipts on the Hand-in tab, others on Expenses) – as long as Finance doesn't have the paper receipt yet; after that, ask Finance.",
        },
        result: "The claim appears on **Expenses** under **Open claims** with its next step: **Hand the paper receipt to Finance**.",
        phone: "Expenses is behind **Menu** in the tab bar; an event's Hand-in tab is the same as on a laptop.",
      },
      {
        id: "follow",
        title: "Hand it in and follow it",
        purpose: "Your claim moves through four steps. Expenses always shows where it is and whose turn it is.",
        steps: [
          "**Registered** → hand the paper receipt to Finance.",
          "**Paper receipt received** → Finance checks it next.",
          "**Checked** → paid with the next monthly payout.",
          "**Paid** – or **Rejected**, with the reason.",
          "On **Expenses**: **Open** (money on its way), **Your turn** (paper receipts you still have to hand in), **Paid back**.",
        ],
        shot: "expenses",
        practice: {
          mode: "explore",
          scenario: "A teammate asks: “I registered my receipt three weeks ago – why haven't I been paid?”",
          tasks: [
            { id: "status-read", text: "On Expenses, read the step line under a claim (or in the screenshot). Whose turn is it?", href: "/me/reimbursements" },
            { id: "advice", text: "What would you tell your teammate to check first?" },
          ],
        },
        result: "Paid claims move to **Paid and rejected**. Payouts go out monthly; large claims (over €100) can be paid earlier.",
        check: {
          id: "follow-turn",
          question: "Your claim says “Hand the paper receipt to Finance”. Whose turn is it?",
          choices: [
            { text: "Yours – Finance can't check it without the paper receipt", correct: true, feedback: "Right. That's what Your turn counts." },
            { text: "Finance's – they're checking it", feedback: "Not yet: they need the paper receipt first." },
            { text: "Nobody's – it will be paid automatically", feedback: "Without the paper receipt it won't be paid." },
          ],
        },
      },
    ],
    checks: [
      {
        id: "m4-photo",
        question: "Can you upload a photo of your receipt instead of handing in the paper?",
        choices: [
          { text: "No – the original paper receipt is required; MESA only tracks it", correct: true, feedback: "Right. German law requires the original Beleg." },
          { text: "Yes, on the Hand-in tab", feedback: "The Hand-in tab registers the receipt's details – the paper itself goes to Finance." },
          { text: "Yes, by e-mail to Finance", feedback: "Finance needs the original paper receipt." },
        ],
      },
      {
        id: "m4-preapproval",
        question: "On a weekend trip you want to pay for museum tickets for the group. What first?",
        choices: [
          { text: "Ask Finance for pre-approval before buying", correct: true, feedback: "Yes – further expenses on weekend trips need pre-approval first." },
          { text: "Buy them and register the receipt afterwards", feedback: "Without pre-approval MESA suggests €0 for further expenses." },
          { text: "Nothing – trips are always paid in full", feedback: "Helpers get 50 % of further expenses, and only with pre-approval." },
        ],
      },
    ],
    troubleshooting: [
      { q: "The suggested amount is lower than what I paid.", a: "The rule has a cap or a 50 % rate for your role. Finance confirms or adjusts the amount." },
      { q: "MESA says Finance can't pay me.", a: "Add Payout details on Expenses (IBAN or PayPal)." },
      { q: "I lost the paper receipt.", a: "Tell Finance before registering and ask what's possible – they need the original to pay it back." },
    ],
    bonus: { title: "Numbers person", text: "In the receipt studio: what does an OC get back for €25 of food on a 2-day weekend trip?" },
    accomplished: "Money trail mastered. You know how to get every euro you spent for MESA back.",
    card: {
      actions: ["Helper, standard event, €14.50 ticket: how much back?", "Where do you register a receipt for an event? And one not for an event?", "Name the four steps of a claim", "Expenses: what does Your turn count?"],
      bonus: "What needs Finance's OK before you buy?",
    },
  },
  {
    id: "community",
    number: "05",
    title: "Make MESA Better",
    tagline: "Say thank you, and tell us what to improve.",
    objective: "Use Sugar to appreciate others, and send feedback about the app.",
    minutes: 7,
    badge: { name: "Community builder", emoji: "💜", meaning: "You know how to thank people and make the app better." },
    briefing:
      "The event is over, the hand-in is done, the money is paid back. What's left is what makes the next one better: a thank-you to the people who made it happen, and your feedback. Then it starts again – with your next idea.",
    goals: ["Write a sugar note that means something", "Tell IT what would make the app better"],
    concepts: [
      { term: "Sugar", text: "Thank-you notes between members – to a person or a whole team, public or private, signed or anonymous, with a drawing if you like." },
      { term: "Sugar Board", text: "Your page of notes people wrote you: Public and Private · only you." },
      { term: "Feedback", text: "The button in the header: wishes and problems with the app go straight to IT." },
    ],
    workflows: [
      {
        id: "sugar",
        title: "Pass some sugar on",
        purpose: "A specific thank-you keeps volunteers going. Sugar makes it two minutes' work.",
        steps: [
          "**Sugar → Thank someone** (Home's “Pass some sugar on” reminder leads there too).",
          "**To**: a member or a whole team. Optionally pick the event it's about.",
          "**Your message** – and, if you like, a drawing.",
          "**Public on board** or **Private to them**; **Sign as** your first name or **Anonymous**. The line underneath says exactly who will see it.",
          "**Send sugar**.",
        ],
        shot: "sugar-new",
        practice: {
          mode: "studio",
          studio: "sugar",
          scenario: "Someone covered your office hour last week at short notice.",
          tasks: [
            { id: "draft", text: "Draft the note in the sugar studio below." },
            { id: "send", text: "Real, if you mean it: send it in Sugar.", href: "/sugar/new" },
          ],
          safety: "Sending is real – but it's also the point. Anonymous public notes wait for the recipient's OK first.",
        },
        result: "The note lands on their **Sugar Board**; MESA shows them a badge and may tell them in Google Chat. Public notes can get reactions.",
      },
      {
        id: "feedback",
        title: "Make the app better",
        purpose: "Something is hard to find, or broken? IT can only fix what they hear about.",
        steps: [
          "Press **Feedback** in the header.",
          "Pick **Idea or wish** or **Something's not working**, write what you tried and what happened.",
          "**Send feedback** – it goes to IT with the page you were on.",
        ],
        shot: "home",
        practice: {
          mode: "real",
          scenario: "During this Academy something confused you.",
          tasks: [{ id: "fb", text: "Send one piece of feedback with the Feedback button – or note one for later." }],
        },
        result: "IT sees it on their Admin page with your name and the page. Event ideas go to **Ideas**, not here.",
        phone: "On a phone too, **Feedback** is the icon in the top bar, next to your initials.",
      },
    ],
    checks: [
      {
        id: "m5-anon",
        question: "You send an anonymous, public sugar note. What happens?",
        choices: [
          { text: "It waits for the recipient's OK before it shows on their public board", correct: true, feedback: "Right – anonymous public notes are approved by the recipient first." },
          { text: "It's public at once, and nobody can ever know who wrote it", feedback: "It waits for the recipient's OK; if reported, HR can see the author." },
          { text: "Anonymous notes aren't possible", feedback: "They are – Sign as you or Anonymous." },
        ],
      },
      {
        id: "m5-where",
        question: "You'd like MESA to show events on a map. Where does that go?",
        choices: [
          { text: "The Feedback button – it's about the app", correct: true, feedback: "Yes. Ideas is for events, Feedback for the app." },
          { text: "Ideas", feedback: "Ideas is for event proposals. App wishes go through Feedback." },
          { text: "A sugar note to IT", feedback: "Sugar is for thank-yous – but IT would appreciate one too." },
        ],
      },
    ],
    troubleshooting: [
      { q: "I can't find who wrote an anonymous note.", a: "That's on purpose. Only HR sees the author, and only if the note is reported." },
      { q: "Where do ideas for events go?", a: "To Ideas – see Mission 02. The Feedback button is for the app itself." },
    ],
    bonus: { title: "Sugar rush", text: "Thank a whole team (Events, Comms, Finance …) for something specific this month.", href: "/sugar/new" },
    accomplished: "Community builder! You know how to thank people and how to make MESA better.",
    card: {
      actions: ["Draft a specific sugar note for someone in the room", "Sugar: what does the line under Public and Private say?", "Where do app wishes go? Find the button"],
      bonus: "Find a team board on Sugar.",
    },
  },
];

export function mission(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function nextMission(id: MissionId): Mission | undefined {
  const i = MISSIONS.findIndex((m) => m.id === id);
  return MISSIONS[i + 1];
}

export function previousMission(id: MissionId): Mission | undefined {
  const i = MISSIONS.findIndex((m) => m.id === id);
  return i > 0 ? MISSIONS[i - 1] : undefined;
}

/** XP: a practice task 10, a check or a scenario answered right 20, the bonus 30 – never time. */
export const XP = { task: 10, check: 20, scenario: 20, bonus: 30 } as const;

/** Everything that counts for a mission's completion: its tasks and checks (workflow checks included). */
/** Everything that counts for a mission's completion: its tasks, checks (workflow checks included) and scenarios. */
export function missionItems(m: Mission): { tasks: string[]; checks: string[]; scenarios: string[] } {
  const tasks = m.workflows.flatMap((w) => w.practice.tasks.map((t) => `${m.id}:${w.id}:${t.id}`));
  const checks = [...m.workflows.flatMap((w) => (w.check ? [`${m.id}:${w.check.id}`] : [])), ...m.checks.map((c) => `${m.id}:${c.id}`)];
  return { tasks, checks, scenarios: scenariosOf(m.id).map(scenarioKey) };
}

export function maxXp(m: Mission): number {
  const { tasks, checks, scenarios } = missionItems(m);
  return tasks.length * XP.task + checks.length * XP.check + scenarios.length * XP.scenario + XP.bonus;
}

/**
 * A mission's sections, in page order, for the mission navigation: the
 * briefing, each part (workflow) with what counts in it, the scenarios, the
 * knowledge check and the end. `items` are progress ids; none = nothing to tick.
 */
export function missionSections(m: Mission): Array<{ id: string; title: string; short: string; items: string[] }> {
  const { scenarios } = missionItems(m);
  return [
    { id: "briefing", title: "Briefing", short: "Briefing", items: [] },
    ...m.workflows.map((w, i) => ({
      id: w.id,
      title: w.title,
      short: `Part ${i + 1}`,
      items: [...w.practice.tasks.map((t) => `${m.id}:${w.id}:${t.id}`), ...(w.check ? [`${m.id}:${w.check.id}`] : [])],
    })),
    ...(scenarios.length ? [{ id: "scenarios", title: "Scenarios", short: "Scenarios", items: scenarios }] : []),
    { id: "checks", title: "Knowledge check", short: "Check", items: m.checks.map((c) => `${m.id}:${c.id}`) },
    { id: "accomplished", title: "Mission complete", short: "Complete", items: [] },
  ];
}
