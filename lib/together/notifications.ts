// Texts of the appreciation's Chat direct messages (spec "Notifications"):
// warm, short, informal "you"; never a note's text (a digest names only how
// many notes landed, so a private note's words never leave the board), never
// who wrote an anonymous note. The jobs are chosen by
// public.send_appreciation_notifications() (migration 20261213003000) and
// sent by lib/jobs/appreciation.ts. Pure (tests/unit/together.test.ts).

import { bold, link } from "@/lib/chatMarkup";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The day after an event, to its OC and helpers. */
export function thankNudgeMessage(eventTitle: string, composeUrl: string): string {
  return `💌 Want to thank someone from ${bold(eventTitle)}? A short sugar note makes their day. ${link(composeUrl, "Write a note")}`;
}

/** Sunday evening: how many notes landed on the member's own board this week (no text). */
export function sugarDigestMessage(counts: { public: number; private: number }, boardUrl: string): string | null {
  const total = counts.public + counts.private;
  if (total <= 0) return null;
  const privatePart = counts.private ? ` (${counts.private} of them private, only for you)` : "";
  return `🍬 ${plural(total, "new sugar note")} landed on your board this week${privatePart}. ${link(boardUrl, "Open your board")}`;
}

/** Once per semester, when Wrapped opens. */
export function wrappedReadyMessage(semesterLabel: string, wrappedUrl: string): string {
  return `🎁 Your Semester Wrapped is here. ${link(wrappedUrl, `See what you made happen in ${semesterLabel}`)}`;
}

/** Participants' public thank-yous waiting for the event's OC. */
export function participantNotesMessage(pending: number, eventTitle: string, boardUrl: string): string | null {
  if (pending <= 0) return null;
  return `💌 ${pending === 1 ? "A participant" : `${pending} participants`} of ${bold(eventTitle)} said thank you. ${pending === 1 ? "Their note is" : "Their notes are"} waiting for your OK before ${pending === 1 ? "it shows" : "they show"} on the board. ${link(boardUrl, "Open your board")}`;
}

/** A Chat error that means "this person cannot get a direct message" (not in Chat, bot blocked): skip, don't retry. */
export function isUnreachable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /\((403|404)\)/.test(message) || /not configured/i.test(message);
}
