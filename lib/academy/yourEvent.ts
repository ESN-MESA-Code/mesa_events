// "When you have an event", the Quick Reference's second page
// (/academy/guide#your-event): the help that only makes sense once a member is on an event's team. Kept out of the missions, which
// every member must be able to finish. Same rules for **bold** as there: a
// label exactly as the app shows it (tests/unit/academyContent.test.ts).

export type Who = "oc" | "helper" | "all";

export const WHO: Record<Who, string> = { oc: "OC", helper: "Helper", all: "Everyone" };

export interface Stage {
  id: string;
  title: string;
  /** Where on the event's page. */
  where: string;
  items: Array<{ who: Who; text: string }>;
}

export const YOUR_EVENT: Stage[] = [
  {
    id: "before",
    title: "Before",
    where: "Event page: Overview, Playbook, Description",
    items: [
      { who: "all", text: "Open **My events**. It shows your next step for each event." },
      { who: "all", text: "Say hi in the event's **Chat space**. The button is at the top of the event's page, next to **Drive folder**." },
      { who: "helper", text: "Read the **Description** and check where and when the team meets." },
      { who: "oc", text: "Start with the **Playbook**. If the event ran before, you'll see what the last team learned. **Copy checklist** brings their tasks, things to bring and notes into your event." },
      { who: "oc", text: "Write the **Description**. It saves as you type, and you can start from an earlier event." },
      { who: "oc", text: "Set the price in the **Pricing** step, even if the event is free. Finance has to approve it." },
      { who: "oc", text: "Is it risky, a hike for example? Fill in the **Risk notice**. Participants accept it when they sign in." },
      { who: "oc", text: "Press **Submit for Comms review**. All of the month's descriptions share one deadline, and Home shows it." },
    ],
  },
  {
    id: "day",
    title: "On the day",
    where: "Event page: Attendance, Cash",
    items: [
      { who: "all", text: "Open **Attendance** and press **Show QR full screen**. Ask people to sign in when they arrive, because some leave early." },
      { who: "all", text: "No phone? Use **Sign in on this device**." },
      { who: "all", text: "Selling something? Count the cash box under **Cash** before you start and again at the end." },
      { who: "all", text: "Keep the paper receipt for anything you pay." },
      { who: "oc", text: "At the end, enter how many people you counted and sign off the attendance list. Sign off the cash box too, if there was one." },
    ],
  },
  {
    id: "after",
    title: "After, best the same evening or the next day",
    where: "Event page: Hand-in, Feedback",
    items: [
      { who: "all", text: "Put your photos in the event's **Drive folder**, and register your own receipts under **Hand-in**. Then bring Finance the paper." },
      { who: "oc", text: "Post the feedback link in the event's WhatsApp group the next day: **Feedback**, then **Copy message**." },
      { who: "oc", text: "Fill in **Report & debrief**. **What went well?** is shown publicly on ESN Activities. The rest is for the next team." },
    ],
  },
  {
    id: "changes",
    title: "If plans change",
    where: "Event page: Overview",
    items: [
      { who: "all", text: "Can't come? Press **Drop out** next to your name as early as you can, and help find someone in the Chat space." },
      { who: "oc", text: "Too few people? MESA asks you. **Run it anyway**, or ask the Events team to cancel." },
      { who: "oc", text: "It can't take place, or needs a new date? The Events team decides that. You can ask them to cancel on the event's page, under **Manage event**." },
    ],
  },
];

/** Shown under the Quick Reference, on screen only: what a member may miss, and why. */
export const YOUR_EVENT_QUESTIONS: Array<{ q: string; a: string }> = [
  { q: "Where is the Cash or Feedback page?", a: "Cash is for the event's team, Events, Finance and the Board. Feedback is for the OC and the Board, once the event has started." },
  { q: "The hand-in isn't open yet.", a: "It opens on the day of the event." },
  { q: "The Playbook is empty.", a: "The event is probably new. If it ran before under another name, tell the Events team." },
  { q: "I'm on the team, but not in the Chat space.", a: "MESA adds you shortly after you join. If it doesn't, tell the OC or the Events team." },
];
