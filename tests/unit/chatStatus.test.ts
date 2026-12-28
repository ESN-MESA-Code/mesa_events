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
  title: "Pub quiz", startsAt: "2026-11-05T18:00:00Z", endsAt: "2026-11-05T21:00:00Z", place: "Import Export (Dachauer Straße 114, 80636 München)", meeting: "", mapUrl: "https://maps/x",
  url: "https://e/events/e1", photosUrl: null, workspaceUrl: null, room: null, ocs: ["Olga Organiser"], helpers: ["Hugo Helper", "Hana Helper"],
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
  type Button = { text: string; type?: string; onClick: { openLink: { url: string } } };
  type Widget = { decoratedText?: { topLabel?: string; text: string; bottomLabel?: string; button?: Button }; buttonList?: { buttons: Button[] }; textParagraph?: { text: string } };
  const sections = (over: Partial<ChecklistInput> = {}, e: Partial<StatusEvent> = {}) => {
    const s = eventStatus({ ...event, ...e }, input(over));
    expect(() => checkCard(s)).not.toThrow();
    return (s.card as { sections: { header?: string; collapsible?: boolean; widgets: Widget[] }[] }).sections;
  };
  const buttons = (w: Widget[]) => w.flatMap((x) => x.buttonList?.buttons ?? []);

  const labels = (over: Partial<ChecklistInput> = {}, e: Partial<StatusEvent> = {}) => buttons(sections(over, e).at(-1)!.widgets).map((b) => b.text);
  /** The section between the facts and the pages. */
  const middle = (over: Partial<ChecklistInput> = {}, e: Partial<StatusEvent> = {}) => sections(over, e)[3]!.widgets.map((w) => w.decoratedText).filter((d) => !!d);

  it("says everything once: the title, how far it is, the facts, then the next step (2026-12-28)", () => {
    const { card } = eventStatus(event, input());
    expect(sections()[0]!.widgets).toMatchObject([{ decoratedText: { text: "<b>Pub quiz</b>", startIcon: { iconUrl: "https://e/apple-icon.png" } } }]);
    expect(sections()[1]!.widgets).toMatchObject([{ decoratedText: { topLabel: "Step 2 of 6", text: "<b>Roster confirmed</b>", bottomLabel: "● ● ○ ○ ○ ○" } }]);
    expect(JSON.stringify(card).match(/5 Nov 2026/g)).toHaveLength(1);
    expect(sections()[2]!.widgets.map((w) => w.decoratedText!.topLabel)).toEqual(["When", "Where", "OC", "Helpers · 2 of 2"]);
    const next = sections()[3]!.widgets;
    expect(next[0]!.decoratedText).toMatchObject({ topLabel: "Next step for the OC", text: "<b>Write the description</b>", bottomLabel: "Due Wed, 28 Oct 2026, 23:59" });
    expect(buttons(next)).toEqual([{ text: "Open the description", type: "FILLED", onClick: { openLink: { url: "https://e/events/e1/description#description" } } }]);
    expect(middle({ now: at("2026-10-30T10:00:00Z") })[0]!.bottomLabel).toContain("Late – was due");
  });
  it("facts have a map and open slots a button beside them", () => {
    const facts = sections({ helpers: 1 }, { helpers: ["Hugo <Helper>"] })[2]!.widgets.map((w) => w.decoratedText!);
    expect(facts.find((f) => f.topLabel === "Where")!.button).toMatchObject({ text: "Map", onClick: { openLink: { url: "https://maps/x" } } });
    expect(facts.find((f) => f.topLabel === "Helpers · 1 of 2")).toMatchObject({ text: "Hugo &lt;Helper&gt;", button: { text: "See slot" } });
    expect(sections({}, { mapUrl: null })[2]!.widgets.every((w) => !w.decoratedText!.button)).toBe(true);
  });
  it("review, Finance and room in one line: an answer first, else all that is waited for", () => {
    const line = (over: Partial<ChecklistInput>, e: Partial<StatusEvent> = {}) => middle(over, e).map((d) => `${d.topLabel}: ${d.text}`);
    expect(line({ description: "submitted", budget: "submitted" }, { room: "requested" })).toEqual(["Waiting for: Comms reviews the description · Finance checks the budget · HR books the room"]);
    expect(line({ description: "submitted" }, { room: "declined" })).toEqual(["Room: HR could not book a room"]);
    // What the OC has to do about it is the next step, not said twice.
    expect(line({ description: "changes_requested", budget: "submitted" })).toEqual(["Waiting for: Finance checks the budget", "Next step for the OC: <b>Fix the description (Comms asked for changes)</b>"]);
    expect(line({ description: "submitted", budget: "declined" })).toEqual(["Waiting for: Comms reviews the description", "Next step for the OC: <b>Change the budget (Finance declined it)</b>"]);
    expect(line({ description: "published" }, { room: "booked" })).toEqual(["Next: <b>All set – the attendance list opens on the day</b>"]);
    expect(eventStatus({ ...event, room: "requested" }, input()).text).toContain("⏳ *Waiting for:* HR books the room\n➡️ *Next:* Write the description");
  });
  it("the last buttons follow the stage; the Drive folder is always there", () => {
    expect(labels()).toEqual(["Open event"]); // the description has its button above
    expect(labels({ description: "published" }, { workspaceUrl: "https://drive/w" })).toEqual(["Open event", "Description", "Drive folder"]);
    const done = { now: at("2026-11-07T10:00:00Z"), listSignedOff: true, photosIn: true, reportIn: true };
    expect(labels(done, { photosUrl: "https://drive/x" })).toEqual(["Open event", "Hand-in", "Photos"]);
    expect(sections(done)).toHaveLength(4);
    expect(labels({ status: "cancelled" })).toEqual(["Open event"]);
  });
});
