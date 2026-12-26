// The mission bar's questions, tips and highlights, per practice task
// ("mission:workflow:task"). Kept apart from the missions' texts: these turn a
// tick-box into a short exchange – a question with feedback, a number that is
// checked, or your own words compared with what to look for. Every answer
// restates what the mission already says (lib/academy/missions.ts); nothing
// here is new about MESA. `spot` selectors are checked by tests/e2e/academy.spec.ts.
import type { Ask, Task } from "./types";

/** `phone`: where it is on a phone, for spots a phone doesn't show (the header's navigation sits behind Menu there). */
type Guide = { ask?: Ask; tell?: string; spot?: string; phone?: string };

const choice = (question: string, right: [string, string], ...wrong: Array<[string, string]>): Ask => ({
  kind: "choice",
  question,
  choices: rotate([{ text: right[0], correct: true, feedback: right[1] }, ...wrong.map(([text, feedback]) => ({ text, feedback }))], question.length),
});
/** The right answer's place differs from question to question, but stays put between visits. */
function rotate<T>(xs: T[], by: number): T[] {
  const k = by % xs.length;
  return [...xs.slice(k), ...xs.slice(0, k)];
}
const words = (question: string, reveal: string, placeholder?: string): Ask => ({ kind: "text", question, reveal, placeholder });

export const GUIDE: Record<string, Guide> = {
  // Mission 01
  "basecamp:sign-in:roles": {
    spot: '[data-testid="profile-button"]',
    ask: choice(
      "Where do your roles come from?",
      ["From the Google groups you're in", "Right. A missing or wrong role is a Google-group question – tell IT."],
      ["You pick them in your profile", "You can't pick them: they come from the Google groups you're in."],
      ["The Events team sets them in MESA", "Not in MESA: they come from the Google groups you're in."],
    ),
  },
  "basecamp:sign-in:profile": {
    spot: '[data-testid="profile-button"]',
    ask: choice(
      "What does “How visible do you want to be?” decide?",
      ["Whether thank-you notes to or from you may appear on the website", "Right – and you can change it here any time."],
      ["Who can see your phone number", "MESA doesn't show phone numbers. It's about thank-you notes on the website."],
      ["Whether MESA writes to you in Google Chat", "No – it's about thank-you notes on the website."],
    ),
  },
  "basecamp:read-home:figures": {
    spot: '[data-testid="home-stats"]',
    ask: words("How many to-dos do you have?", "Your to-dos counts what waits for you. The same things are listed in Your priorities, most urgent first.", "e.g. 1"),
  },
  "basecamp:read-home:deadline": {
    ask: words("Your next deadline:", "It's under Your to-dos and on the chip in Your priorities (for example “Due in 4 days”). Nothing there? Then nothing is due – you're up to date."),
  },
  "basecamp:read-home:upcoming": {
    ask: words("Your next event – or the first one in Help wanted:", "Your upcoming events lists what you're on. Help wanted lists events, office hours and Stammtisch that still need someone."),
  },
  "basecamp:news:badges": {
    spot: 'header a[href="/volunteer"]',
    phone: "On a phone: tap **Menu** at the bottom right – Volunteer is listed there, and Menu shows a dot while the form waits.",
    ask: choice(
      "A badge next to Volunteer means …",
      ["The volunteer form waits for your answer", "Right – it goes away once you submit. A badge on Sugar means new thank-you notes."],
      ["You have new messages in MESA", "MESA has no inbox. The Volunteer badge is the open form."],
      ["An event was cancelled", "No – it's the volunteer form waiting for your answer."],
    ),
  },
  "basecamp:news:chat": { tell: "MESA writes to you in Google Chat: in your events' Chat spaces, and as direct messages – reminders, or a thank-you someone wrote you." },
  "basecamp:news:subscribe": { tell: "If MESA gives you a calendar link there, it is personal: don't share it." },

  // Mission 02
  "events:idea:inspire": { tell: "Get inspired lists earlier events – you can propose one again." },
  "events:idea:pitch": {
    ask: words("Your pitch – what, why, rough costs:", "A good pitch answers: what is it, why would internationals love it, what does it roughly cost? You become the OC of your idea by default."),
  },
  "events:idea:propose": { tell: "It shows under Your ideas as Waiting for Events – you can withdraw it until then." },
  "events:browse:filter": {
    ask: choice(
      "Which filter shows only the events and duties you're on?",
      ["Mine", "Right – the same ones are on My events."],
      ["ESN events", "That's every ESN event. Mine shows only yours."],
      ["Internal", "That's internal events. Mine shows only yours."],
    ),
  },
  "events:browse:pick": { ask: words("Which event did you pick?", "Keep it open – the next part reads its page.") },
  "events:event-page:facts": {
    ask: words("Date, place, price and OC:", "Date, time, place, capacity and price are at the top of the page; the OC is under Team."),
  },
  "events:event-page:description": {
    ask: choice(
      "Who is the Description tab's text for?",
      ["The participants", "Right – it's the text participants see. Comms reviews and publishes it."],
      ["Only the OC", "The OC writes it, but it's for the participants."],
      ["Only the Comms team", "Comms reviews and publishes it – it's for the participants."],
    ),
  },
  "events:event-page:slots": {
    ask: choice(
      "An event still needs a helper. Where do you see that?",
      ["Under Open slots, with a button to claim it", "Right – any member can claim an open slot."],
      ["Only in its Chat space", "You'd see it on the event page too: Open slots."],
      ["Nowhere – the Events team decides", "Open slots are for everyone: the event page shows them with a claim button."],
    ),
  },
  "events:form:open-form": {
    spot: 'header a[href="/volunteer"]',
    phone: "On a phone: tap **Menu** at the bottom right – Volunteer is listed there, and Menu shows a dot while the form waits.",
    ask: words("The form's deadline:", "It's on Volunteer and in Your priorities on Home. After it, MESA makes the roster and the Events team confirms it."),
  },
  "events:form:how-made": {
    ask: choice(
      "You mark every event as Top choice. What happens?",
      ["Nothing stands out – answers count relative to each other", "Right. Keep Top choice for real favourites."],
      ["You get all of them", "You get at most as many as you said you can do."],
      ["You become OC everywhere", "Being OC is a separate answer – and you get at most as many events as you said."],
    ),
  },
  "events:form:submit": { tell: "Submitted? Your answers are locked for the month. If you really must change something, the Events team can clear them." },
  "events:duties:duty-find": {
    ask: choice(
      "A date says Full. What does that mean?",
      ["Nothing is free on it", "Right. Help takes an open place on the dates that have one."],
      ["You can still join as a helper", "Full means no place is free – not as helper either."],
      ["The date is cancelled", "It still happens – it just has nobody missing."],
    ),
  },
  "events:duties:duty-take": {
    ask: choice(
      "Until when can you drop out of a duty yourself?",
      ["Up to 48 hours before", "Right. After that, talk to the OC."],
      ["Any time", "Up to 48 hours before – after that, talk to the OC."],
      ["Never – only the OC can remove you", "You can, yourself, up to 48 hours before."],
    ),
  },
  "events:claim:claim-find": { spot: '[data-testid="home-open-slots"]', tell: "Help wanted is on Home; the Calendar shows the same events." },
  "events:claim:claim-dialog": {
    ask: choice(
      "You confirm “Yes, I'll help”. What happens?",
      ["The OC is told and you're added to the event's Chat space", "Right – so only confirm if you mean it."],
      ["Nothing until next month's roster", "It's immediate: the OC is told at once."],
      ["Every member gets a message", "Only the OC is told – and you join the event's Chat space."],
    ),
  },

  // Mission 03
  "teamwork:my-team:my-events": {
    ask: words("Your next step for your next event:", "Each row on My events shows your role, the time and your next step. Nothing there yet? Events come from the volunteer form or from claiming a slot."),
  },
  "teamwork:my-team:team": {
    ask: choice(
      "You have a question about the event. Where do you ask?",
      ["In the event's Chat space", "Right – the whole team sees it, and MESA posts there too."],
      ["With the Feedback button", "That's for the app. Questions about an event go to its Chat space."],
      ["In a sugar note to the OC", "Sugar is for thank-yous. Ask in the event's Chat space."],
    ),
  },
  "teamwork:my-team:space": { tell: "MESA adds and removes people in the Chat space by itself, and posts there: the welcome, roster changes, the published description, reminders." },
  "teamwork:responsibilities:status": {
    ask: choice(
      "Status on the Overview groups an event's steps into …",
      ["Before, On the day, After", "Right – each step links to where it's done."],
      ["Draft, Review, Published", "Status has Before, On the day and After."],
      ["Week 1 to week 4", "Status has Before, On the day and After."],
    ),
  },
  "teamwork:responsibilities:roles": {
    ask: words("OC and helper – one sentence each:", "OC: owns the event – details, description, attendance list, hand-in. Helper: helps on the day, for example with check-in, and registers own receipts."),
  },
  "teamwork:description:draft": { tell: "The studio runs MESA's own checks – the real Description tab shows the same ones before you submit." },
  "teamwork:description:read": {
    ask: choice(
      "Who approves what?",
      ["Comms the text, Finance the price", "Right – with both, MESA posts it to the event's Chat space."],
      ["The Events team approves both", "The Events team plans the month. The text is Comms', the price Finance's."],
      ["The OC approves their own text", "The OC writes it; Comms reviews it, and Finance approves the price."],
    ),
  },
  "teamwork:drop-out:dropout-where": {
    ask: choice(
      "Who sees the reason you give when you drop out?",
      ["Only the OC and the Events team", "Right – and no health details: “can't make it” is enough."],
      ["Everyone on the event's team", "Only the OC and the Events team see it."],
      ["Every member", "Only the OC and the Events team see it."],
    ),
  },
  "teamwork:drop-out:dropout-msg": {
    ask: words("Your message for the Chat space:", "For example: “Sorry, I can't make it on Thursday – my place is open in MESA, can anyone take it?” Early, short, no health details."),
  },
  "teamwork:event-day:attendance-tab": {
    ask: choice(
      "What does Finance see of the attendance list?",
      ["The counts – not the names", "Right. That's why participants can trust it with their details."],
      ["Every name and nationality", "Finance sees only the counts, not the names."],
      ["Nothing at all", "Finance sees the counts – they matter for ESN's funding."],
    ),
  },
  "teamwork:event-day:cash-steps": {
    ask: words("The four steps of the cash box – and who signs it off:", "1 · Count the box at the start → 2 · Running → 3 · Count the box at the end → 4 · Check and sign off. The OC signs it off; Finance checks it."),
  },
  "teamwork:event-day:no-phone": {
    ask: choice(
      "A participant has no phone. What do you do?",
      ["Sign in on this device – on your phone", "Right – it clears the form after each person."],
      ["Write the name on paper", "Use Sign in on this device: it opens the form on your phone and clears it after each person."],
      ["Nothing – the headcount covers them", "Their sign-in counts for the funding: use Sign in on this device."],
    ),
  },
  "teamwork:hand-in:handin-tab": { tell: "The bar: Attendance · Photos · Report · Who was missing (only if needed) · Receipts – and ESN Activities for ESN events." },
  "teamwork:hand-in:report-public": {
    ask: choice(
      "Which part of the event report is shown publicly on ESN Activities, as the event's outcome?",
      ["What went well?", "Right – 1–2 sentences, written for the public."],
      ["What could be better?", "The field marked as the public outcome is What went well?."],
      ["How many people with accessibility needs took part", "The public outcome is What went well?. The accessibility note never has names or health details."],
    ),
  },
  "teamwork:hand-in:helper-part": {
    ask: choice(
      "Which hand-in steps can a helper do?",
      ["Photos, and their own receipts", "Right. The sign-offs and the report are the OC's."],
      ["The event report", "The report is the OC's."],
      ["Signing off the attendance list", "The OC signs the list off."],
    ),
  },
  "teamwork:playbook:playbook-tab": { tell: "Runs belong together by the event's format – or, without one, by the same name. Before the event the last run's lessons are on top." },
  "teamwork:playbook:playbook-before": {
    ask: choice(
      "Which button is it?",
      ["Take over the lists", "Right – its prep steps and materials, nothing ticked yet."],
      ["Save the lists", "That saves your own changes to the lists. The last run's lists come in with Take over the lists."],
      ["Copy message", "That's the feedback message on the Feedback tab. Here it's Take over the lists."],
    ),
  },
  "teamwork:playbook:playbook-after": {
    ask: words(
      "Which of them helps the next team most – and what would you write there?",
      "What should the next team do differently? – concrete tips: what to book earlier, what to change, what to skip. No participant names.",
    ),
  },

  // Mission 04
  "money:rules:calc": {
    ask: { kind: "number", question: "You helped at a standard event and paid €14.50 for the ticket. How much do you get back?", unit: "€", answer: 7.25, right: "Right: helpers get 50 % of a ticket at a standard event, up to €8.", hint: "Helpers get 50 % of a ticket at a standard event, up to €8." },
  },
  "money:register:find-handin": {
    ask: choice(
      "Where do you register a receipt for an event?",
      ["Event → Hand-in → Receipts", "Right. Not for an event: Expenses → Expense not for an event."],
      ["Expenses → Expense not for an event", "That's for expenses outside an event. For an event: its Hand-in tab → Receipts."],
      ["Send a photo to Finance", "MESA doesn't take photos – register it on the event's Hand-in tab, and hand Finance the paper."],
    ),
  },
  "money:register:find-general": { tell: "First time? Add your Payout details (IBAN or PayPal) – once, for all your claims." },
  "money:follow:status-read": {
    ask: choice(
      "A claim says Paper receipt received. What comes next?",
      ["Finance checks it", "Right: then Checked, and paid with the next monthly payout."],
      ["It's paid at once", "First Finance checks it; it's paid with the next monthly payout."],
      ["You register it again", "No need – Finance checks it next."],
    ),
  },
  "money:follow:advice": {
    ask: words("What would you tell them?", "Look at Expenses → Your turn: if it says “Hand the paper receipt to Finance”, Finance can't check it yet. Payouts go out monthly."),
  },

  // Mission 05
  "community:sugar:draft": {
    ask: words("Your note – a draft, nothing is sent:", "Specific beats general: say what they did and what it changed – not “thanks for everything”."),
  },
  "community:sugar:send": { tell: "Anonymous public notes wait for the recipient's OK before they show." },
  "community:feedback:fb": {
    spot: '[data-testid="app-feedback-button"]',
    ask: choice(
      "You have an idea for an event. Where does it go?",
      ["Ideas", "Right. The Feedback button is for the app itself."],
      ["The Feedback button", "Feedback is for the app. Event ideas go to Ideas."],
      ["A sugar note to the Events team", "Sugar is for thank-yous. Event ideas go to Ideas."],
    ),
  },
};

/** A task with its mission-bar question, tip and highlight, if it has any. */
export function guided(mission: string, workflow: string, t: Task): Task {
  return { ...t, ...GUIDE[`${mission}:${workflow}:${t.id}`] };
}
