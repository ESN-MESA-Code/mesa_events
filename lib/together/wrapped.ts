// Semester Wrapped (spec "Semester Wrapped"): the texts of the personal card,
// its story pages and the shared image. Personal counts are fine here: only
// the member sees them, and the image leaves only through Share. Pure
// (tests/unit/together.test.ts).
import type { WrappedData } from "@/lib/together/load";

type Open = Extract<WrappedData, { available: true }>;

/** "Winter 26/27 · Wrapped" from "Winter 2026/27"; "Summer 26 · Wrapped" from "Summer 2026". */
export function wrappedKicker(semesterLabel: string): string {
  return `${semesterLabel.replace(/\b20(\d\d)\//, "$1/").replace(/\b20(\d\d)\b/, "$1")} · Wrapped`;
}

/** "Lena's semester", "James' semester". */
export function wrappedTitle(firstName: string): string {
  const name = firstName.trim() || "Your";
  if (name === "Your") return "Your semester";
  return `${name}${/s$/i.test(name) ? "'" : "'s"} semester`;
}

export function notesLine(received: number, fromParticipants: number): string {
  if (received === 0) return "No sugar notes yet this semester. Maybe you'll be the one to start: thank someone today.";
  const notes = received === 1 ? "1 sugar note" : `${received} sugar notes`;
  const part = fromParticipants ? `, ${fromParticipants === received ? (received === 1 ? "and it came" : "all of them") : `${fromParticipants} of them`} from event participants` : "";
  return `${notes} landed on your board${part}.`;
}

export interface StoryPage {
  key: string;
  kicker: string;
  big: string;
  text: string;
}

/** The story pages before the summary card (tap through on phones). */
export function storyPages(w: Open): StoryPage[] {
  const pages: StoryPage[] = [
    { key: "events", kicker: "You helped make", big: String(w.events_count), text: w.events_count === 1 ? "event happen" : "events happen" },
    { key: "people", kicker: "Side by side with", big: String(w.people_worked_with), text: w.people_worked_with === 1 ? "person you worked with" : "people you worked with" },
  ];
  if (w.first_time_oc) pages.push({ key: "oc", kicker: "Your first time as OC", big: w.first_time_oc.title, text: "Organised by you, for the first time." });
  pages.push({ key: "notes", kicker: "Sugar on your board", big: String(w.notes_received), text: notesLine(w.notes_received, w.notes_from_participants) });
  return pages;
}
