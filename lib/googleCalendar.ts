// What an entry in a member's "MESA Events" Google calendar looks like
// (2026-12-26). Each kind has its own named colour (a label of that calendar),
// and the member's own duties also say so in the title and mark them as busy.
// Pure (tests/unit/googleCalendar.test.ts).
import type { CalendarEntryBody, CalendarLabel } from "@/lib/google/types";
import { DEFAULT_LENGTH_MS } from "@/lib/ical";
import { INTERNAL_KIND_LABELS, type InternalKind } from "@/lib/internal";

/** On: members get their Google calendar, and the personal iCal link is retired (docs/DEPLOY.md). */
export const googleCalendarSync = (env: Record<string, string | undefined> = process.env) => env.GOOGLE_CALENDAR_SYNC === "on";

export const CALENDAR_NAME = "MESA Events";
export const CALENDAR_DESCRIPTION = "Kept up to date by the MESA Events app – changes made here are overwritten. Turn it off in the app, on the Calendar page.";

/** Label ids must be UUIDs; fixed, so every calendar has the same. */
export const LABELS = {
  oc: { id: "6d657361-0000-4000-8000-000000000001", name: "I'm the OC", color: "#d81b60" },
  helper: { id: "6d657361-0000-4000-8000-000000000002", name: "I'm helping", color: "#ef6c00" },
  event: { id: "6d657361-0000-4000-8000-000000000003", name: "ESN event", color: "#039be5" },
  office: { id: "6d657361-0000-4000-8000-000000000004", name: "Office hour", color: "#0b8043" },
  internal: { id: "6d657361-0000-4000-8000-000000000005", name: "Internal", color: "#5e35b1" },
} as const satisfies Record<string, CalendarLabel>;

export interface CalendarItem {
  uid: string;
  kind: string;
  /** The member's own part: oc, helper, attendee (signed up) – or none. */
  part: string | null;
  title: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  description: string | null;
  path: string;
  cancelled: boolean;
}

/** Google's entry ids: only 0–9 and a–v. "event-<uuid>@mesa" → "ev<hex>". */
export function entryId(uid: string): string {
  const m = /^(event|internal)-([0-9a-f-]{36})@mesa$/.exec(uid);
  if (!m) throw new Error(`Unknown calendar item ${uid}`);
  return `${m[1] === "event" ? "ev" : "in"}${m[2]!.replace(/-/g, "")}`;
}

export function labelOf(item: Pick<CalendarItem, "kind" | "part">): CalendarLabel {
  if (item.part === "oc") return LABELS.oc;
  if (item.part === "helper") return LABELS.helper;
  if (item.kind === "event") return LABELS.event;
  return item.kind === "office_hour" ? LABELS.office : LABELS.internal;
}

export function calendarEntry(item: CalendarItem, baseUrl: string): CalendarEntryBody {
  const mine = item.part === "oc" ? "OC: " : item.part === "helper" ? "Helper: " : "";
  const url = `${baseUrl}${item.path}`;
  const end = item.ends_at && Date.parse(item.ends_at) > Date.parse(item.starts_at) ? item.ends_at : new Date(Date.parse(item.starts_at) + DEFAULT_LENGTH_MS).toISOString();
  const kind = item.kind === "event" || item.kind === "members_event" ? null : INTERNAL_KIND_LABELS[item.kind as InternalKind];
  return {
    summary: `${item.cancelled ? "Cancelled: " : ""}${mine}${item.title}`,
    description: [kind, item.description, url].filter(Boolean).join("\n\n"),
    location: item.location ?? "",
    start: { dateTime: new Date(item.starts_at).toISOString() },
    end: { dateTime: new Date(end).toISOString() },
    eventLabelId: labelOf(item).id,
    // Only what the member is part of blocks their time.
    transparency: item.part && !item.cancelled ? "opaque" : "transparent",
    status: "confirmed",
    source: { title: CALENDAR_NAME, url },
  };
}
