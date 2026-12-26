import { describe, expect, it } from "vitest";
import { calendarEntry, entryId, labelOf, LABELS, type CalendarItem } from "@/lib/googleCalendar";
import { eventsIcs } from "@/lib/site/events";
import type { SiteEvent } from "@/lib/public-data";

const uuid = "0a1b2c3d-0000-4000-8000-00000000abcd";
const item: CalendarItem = {
  uid: `event-${uuid}@mesa`, kind: "event", part: null, title: "Pub quiz", starts_at: "2027-01-15T18:00:00+00:00", ends_at: null,
  location: "Leo 11", description: "Meeting point: U3", path: `/events/${uuid}`, cancelled: false,
};

describe("entries of a member's Google calendar", () => {
  it("ids only use what Google allows, and differ per kind", () => {
    expect(entryId(item.uid)).toMatch(/^[a-v0-9]{5,}$/);
    expect(entryId(`internal-${uuid}@mesa`)).toMatch(/^[a-v0-9]{5,}$/);
    expect(entryId(`internal-${uuid}@mesa`)).not.toBe(entryId(item.uid));
    expect(() => entryId("x")).toThrow();
  });

  it("a colour per kind: own duty before anything else", () => {
    expect(labelOf({ kind: "event", part: "oc" })).toBe(LABELS.oc);
    expect(labelOf({ kind: "office_hour", part: "helper" })).toBe(LABELS.helper);
    expect(labelOf({ kind: "event", part: null })).toBe(LABELS.event);
    expect(labelOf({ kind: "office_hour", part: null })).toBe(LABELS.office);
    expect(labelOf({ kind: "tuesday_talk", part: "attendee" })).toBe(LABELS.internal);
    expect(labelOf({ kind: "members_event", part: null })).toBe(LABELS.internal);
  });

  it("only the member's own duties are named in the title and block their time", () => {
    const open = calendarEntry(item, "https://mesa.test");
    expect(open).toMatchObject({ summary: "Pub quiz", transparency: "transparent", start: { dateTime: "2027-01-15T18:00:00.000Z" }, end: { dateTime: "2027-01-15T20:00:00.000Z" } });
    expect(open.description).toBe(`Meeting point: U3\n\nhttps://mesa.test/events/${uuid}`);
    expect(calendarEntry({ ...item, part: "oc" }, "")).toMatchObject({ summary: "OC: Pub quiz", transparency: "opaque" });
    expect(calendarEntry({ ...item, part: "helper", cancelled: true }, "")).toMatchObject({ summary: "Cancelled: Helper: Pub quiz", transparency: "transparent" });
  });
});

describe("the website's calendar of all public events", () => {
  it("has every event, says which are cancelled, and links to the event page", () => {
    const e = { id: "1", slug: "pub-quiz", title: "Pub, quiz", startsAt: item.starts_at, endsAt: null, status: "upcoming", description: "Line one\nLine two", location: "Leo 11", meetingPoint: null } as unknown as SiteEvent;
    const ics = eventsIcs([e, { ...e, id: "2", slug: "hike", title: "Hike", status: "cancelled" }], "https://mesa.test", new Date("2026-12-26T10:00:00Z"));
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(ics).toContain("SUMMARY:Pub\\, quiz\r\n");
    expect(ics).toContain("SUMMARY:Cancelled: Hike\r\n");
    expect(ics).toContain("URL:https://mesa.test/events/pub-quiz\r\n");
    expect(ics).toContain("Line one\\nLine two");
    // The post's markup and a cut in the middle of an emoji do not reach the calendar (2026-12-26).
    const long = eventsIcs([{ ...e, description: `*PUB QUIZ*\n${"🥨".repeat(700)}` }], "https://mesa.test").replace(/\r\n /g, "");
    expect(long).toContain("DESCRIPTION:PUB QUIZ\\n🥨");
    expect(long).toContain("🥨…\\n\\nhttps://");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
});
