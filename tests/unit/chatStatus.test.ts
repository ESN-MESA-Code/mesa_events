import { describe, expect, it } from "vitest";
import { eventStage, eventStatus, type StatusEvent } from "@/lib/chatStatus";
import { checkCard } from "@/lib/google/rules";
import type { ChecklistInput } from "@/lib/checklist";

const at = (iso: string) => Date.parse(iso);
const input = (over: Partial<ChecklistInput> = {}): ChecklistInput => ({
  status: "confirmed", startsAt: "2026-11-05T18:00:00Z", now: at("2026-10-20T10:00:00Z"), hasOc: true, helpers: 2, helpersNeeded: 2,
  chatSpace: "created", description: "missing", descriptionDeadline: "2026-10-28T22:59:00Z", listSignedOff: false, photos: null, photosIn: false,
  noPhotos: false, reportIn: false, receipts: 0, belegeMissing: 0, myBelegeMissing: 0, cashBox: "none", budget: "approved", ...over,
});
const event: StatusEvent = {
  title: "Pub quiz", startsAt: "2026-11-05T18:00:00Z", endsAt: "2026-11-05T21:00:00Z", place: "Import Export (Dachauer Straße 114, 80636 München)", meeting: "",
  url: "https://e/events/e1", photosUrl: null, ocs: ["Olga Organiser"], helpers: ["Hugo Helper", "Hana Helper"],
};

describe("the event's stage", () => {
  const end = event.endsAt;
  it("moves from planning to done", () => {
    expect(eventStage(input({ status: "understaffed" }), end)).toBe("Planning");
    expect(eventStage(input(), end)).toBe("Roster confirmed");
    expect(eventStage(input({ description: "published" }), end)).toBe("Description published");
    expect(eventStage(input({ now: at("2026-11-04T23:30:00Z") }), end)).toBe("Event day"); // 00:30 in Berlin
    expect(eventStage(input({ now: at("2026-11-05T20:00:00Z") }), end)).toBe("Event day");
    expect(eventStage(input({ now: at("2026-11-05T21:00:00Z") }), end)).toBe("Hand-in");
    const done = { now: at("2026-11-07T10:00:00Z"), listSignedOff: true, photosIn: true, reportIn: true };
    expect(eventStage(input(done), end)).toBe("Done");
    expect(eventStage(input({ ...done, belegeMissing: 1 }), end)).toBe("Hand-in");
    expect(eventStage(input({ ...done, cashBox: "open" }), end)).toBe("Hand-in");
  });
  it("a trip is on until its end; without an end, four hours", () => {
    expect(eventStage(input({ now: at("2026-11-06T09:00:00Z") }), "2026-11-07T18:00:00Z")).toBe("Event day");
    expect(eventStage(input({ now: at("2026-11-05T21:59:00Z") }), null)).toBe("Event day");
    expect(eventStage(input({ now: at("2026-11-05T22:00:00Z") }), null)).toBe("Hand-in");
  });
  it("cancelled wins", () => expect(eventStage(input({ status: "cancelled" }), end)).toBe("Cancelled"));
});

describe("the status message", () => {
  it("says what, when, where, who, the stage, what is next, and links", () => {
    expect(eventStatus(event, input()).text).toBe(
      [
        "📌 *Pub quiz*",
        "🗓️ Thu, 5 Nov 2026, 19:00–22:00",
        "📍 Import Export (Dachauer Straße 114, 80636 München)",
        "👤 *OC:* Olga Organiser",
        "🙋 *Helpers:* Hugo Helper, Hana Helper",
        "🚦 *Stage:* Roster confirmed (2 of 6)",
        "➡️ *Next:* Write the description – due Wed, 28 Oct 2026, 23:59",
        "",
        "<https://e/events/e1|Open event>  ·  <https://e/events/e1/description|Description>  ·  <https://e/events/e1/attendance|Attendance list>  ·  <https://e/events/e1/hand-in|Hand in>",
      ].join("\n")
    );
  });
  it("shows open slots, photos and the folder", () => {
    expect(eventStatus({ ...event, ocs: [], helpers: [] }, input({ helpers: 0, hasOc: false })).text).toContain("*OC:* open\n🙋 *Helpers:* none yet (0 of 2)");
    const after = eventStatus({ ...event, photosUrl: "https://drive/x" }, input({ now: at("2026-11-06T10:00:00Z"), photos: 12, photosIn: true })).text;
    expect(after).toContain("📸 *Photos:* 12 in the folder");
    expect(after).toContain("<https://drive/x|Photos>");
  });
  it("a title cannot smuggle in a mention, and the card is escaped", () => {
    const s = eventStatus({ ...event, title: "Quiz <users/all>", place: "A & B <b>" }, input());
    expect(s.text).not.toContain("<users/all>");
    expect(JSON.stringify(s.card)).toContain("A &amp; B &lt;b&gt;");
  });
  it("a trip says both days; done says no next step; the card is one Google takes (2026-12-26)", () => {
    const trip = { ...event, endsAt: "2026-11-07T18:00:00Z" };
    expect(eventStatus(trip, input()).text).toContain("🗓️ Thu, 5 Nov 2026, 19:00 – Sat, 7 Nov 2026, 19:00");
    const done = eventStatus(event, input({ now: at("2026-11-07T10:00:00Z"), listSignedOff: true, photosIn: true, reportIn: true }));
    expect(done.text).toContain("✅ *Stage:* Done (6 of 6)");
    expect(done.text).not.toContain("Next:");
    for (const s of [done, eventStatus(trip, input({ status: "cancelled" })), eventStatus({ ...event, place: "", ocs: [], helpers: [] }, input())]) expect(() => checkCard(s)).not.toThrow();
  });
  it("the card has the same buttons as plain links", () => {
    const card = eventStatus({ ...event, photosUrl: "https://drive/x" }, input()).card as { sections: { widgets: { buttonList?: { buttons: { text: string; onClick: { openLink: { url: string } } }[] } }[] }[] };
    const buttons = card.sections.at(-1)!.widgets[0].buttonList!.buttons;
    expect(buttons.map((b) => b.text)).toEqual(["Open event", "Description", "Attendance list", "Photos", "Hand in"]);
    expect(buttons.every((b) => b.onClick.openLink.url.startsWith("https://"))).toBe(true);
  });
});
