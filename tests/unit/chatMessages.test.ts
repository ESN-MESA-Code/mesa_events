import { describe, expect, it } from "vitest";
import { link, plain, postAsText, quote } from "@/lib/chatMarkup";
import { SPACE_DESCRIPTION_MAX } from "@/lib/google/types";
import { checkCard, checkMessage } from "@/lib/google/rules";
import { budgetReviewMessage, cancellationMessage, eventChangedMessage, eventStatusMessage, joinedMessage, publishedPost, remindOcMessage, roomRequestMessage, rosterMessage, spaceDescription, spaceDisplayName, spaceGuidelines, welcomeMessage, type SpacePerson } from "@/lib/chatMessages";

const event = { id: "e1", title: "Pub quiz", starts_at: "2026-11-05T18:00:00Z" };
const people: SpacePerson[] = [
  { email: "oc@esnmesa.org", name: "Olga Organiser", kind: "oc" },
  { email: "h1@esnmesa.org", name: "Hugo Helper", kind: "helper" },
  { email: "h2@esnmesa.org", name: "Hana Helper", kind: "helper" },
  { email: "comms@esnmesa.org", name: "Cora Comms", kind: "team" },
];

describe("Chat texts", () => {
  it("names the space after the event and its Berlin date", () => {
    expect(spaceDisplayName(event)).toBe("Pub quiz · Thu, 5 Nov 2026, 19:00");
  });

  it("puts the date, OC and helpers into the description (within Chat's limit)", () => {
    expect(spaceDescription(event, people)).toBe("📅 Thu, 5 Nov 2026, 19:00 · OC: Olga Organiser · Helpers: Hugo Helper, Hana Helper");
    expect(spaceDescription(event, [])).toContain("OC: open · Helpers: none yet");
    const long = spaceDescription(event, [{ email: "x", name: "N".repeat(5000), kind: "oc" }]);
    expect(long.length).toBe(SPACE_DESCRIPTION_MAX);
    expect(long.endsWith("…")).toBe(true);
  });

  it("@-mentions OC and helpers in the welcome message, not the teams", () => {
    const text = welcomeMessage(event, people);
    expect(text).toMatch(/^👋 <users\/oc@esnmesa\.org> <users\/h1@esnmesa\.org> <users\/h2@esnmesa\.org> This is the space/);
    expect(text).not.toContain("comms@");
    expect(text).toContain("*Pub quiz*");
  });

  it("lists the roster in the guidelines", () => {
    expect(spaceGuidelines(event, people, "https://e/events/e1")).toContain("Helpers: Hugo Helper, Hana Helper");
  });

  it("announces dropouts with the claim link and tells the OC", () => {
    expect(rosterMessage("dropout", "Hugo Helper", "helper", "oc@esnmesa.org", "https://e/events/e1", "Pub quiz")).toEqual({
      text: "⚠️ Hugo Helper dropped out as helper of *Pub quiz*.\nThe helper slot is open – who can step in? <users/oc@esnmesa.org>",
      buttons: [{ label: "Take the helper slot", url: "https://e/events/e1" }],
    });
    expect(postAsText(rosterMessage("claim", "Mia Member", "oc", null, "https://e/1", "Pub quiz"))).toBe("✅ Mia Member took the open OC slot of *Pub quiz*.\n<https://e/1|Open event>");
  });

  it("welcomes someone who joined later, by name", () => {
    expect(joinedMessage("Pub quiz", "mia@esnmesa.org", "helper", "https://e/1").text).toBe("👋 <users/mia@esnmesa.org> is now helping with *Pub quiz* – welcome! The pinned message has everything you need.");
    expect(joinedMessage("Pub quiz", "mia@esnmesa.org", "oc", "https://e/1").text).toContain("is now an OC of *Pub quiz*");
  });

  it("publishes descriptions with @all", () => {
    expect(publishedPost("Hello")).toBe("Hello\n\n<users/all>");
  });
});

describe("typed text in Chat's markup (2026-12-26)", () => {
  it("cannot end the bold, start a link or mention everybody", () => {
    expect(plain("Quiz <3 *special*\n night")).toBe("Quiz ‹3 ∗special∗ night");
    expect(quote("Storm\n<users/all> <https://evil.example|here>")).toBe("“Storm\n‹users/all› ‹https://evil.example|here›”");
    expect(link("https://e/1", "A | B > C")).toBe("<https://e/1|A / B › C>");
    const evil = "Quiz* <users/all>";
    const e = { ...event, title: evil };
    for (const p of [
      rosterMessage("dropout", evil, "helper", null, "https://e", evil),
      eventStatusMessage("cancelled", e, people, "https://e", evil),
      cancellationMessage("requested", e, { oc: evil, ocEmail: null, events: ["events@esnmesa.org"] }, evil, "https://e"),
      budgetReviewMessage("declined", evil, null, evil, "https://e", null),
      roomRequestMessage("requested", { title: evil, when: "today", people: 3, size: "small", requirements: evil, room: "", note: "" }, null, "https://e"),
      remindOcMessage("description", evil, null, "https://e", null),
    ]) {
      const text = postAsText(p);
      expect(text).not.toContain("<users/all>");
      expect(() => checkMessage(text)).not.toThrow();
    }
  });
});

describe("an event that changed (2026-12-26)", () => {
  const was = { startsAt: "2026-11-05T18:00:00Z", place: "Shamrock", meeting: "" };
  it("says the new and the old date, and asks the OC to change the description", () => {
    expect(eventChangedMessage("Pub quiz", was, { ...was, startsAt: "2026-11-06T18:30:00Z" }, people, "https://e/events/e1", true)).toEqual({
      text: [
        "⏰ *Pub quiz* has changed:",
        "🗓️ Now *Fri, 6 Nov 2026, 19:30* (was Thu, 5 Nov 2026, 19:00)",
        "✍️ <users/oc@esnmesa.org> please change the date in the description too.",
        "Can't make it any more? Drop out on the event page. <users/oc@esnmesa.org> <users/h1@esnmesa.org> <users/h2@esnmesa.org>",
      ].join("\n"),
      buttons: [{ label: "Open event", url: "https://e/events/e1" }, { label: "Change the description", url: "https://e/events/e1/description" }],
    });
  });
  it("names a new place and meeting point, and says nothing when nothing changed", () => {
    const text = eventChangedMessage("Pub quiz", was, { ...was, place: "Import Export", meeting: "Hauptbahnhof at 18:30" }, [], "https://e", false)!.text;
    expect(text).toContain("📍 Now *Import Export* (was Shamrock)\n🤝 *Hauptbahnhof at 18:30*");
    expect(text).not.toContain("description");
    expect(eventChangedMessage("Pub quiz", was, was, people, "https://e", false)).toBeNull();
  });
});

describe("Finance wants to talk about the budget", () => {
  const text = (inSpace: boolean) => budgetReviewMessage("discussing", "Prague", "oc@esnmesa.org", "Is the bus\nworth it?", "https://e", "finance@esnmesa.org", inSpace).text;
  it("here in the space; without one, the OC is told whom to write to (2026-12-26)", () => {
    expect(text(true)).toContain("let's talk here with <users/finance@esnmesa.org>.\n“Is the bus\nworth it?”");
    expect(text(false)).toContain("please write to <users/finance@esnmesa.org>.");
    expect(text(false)).not.toContain("here");
  });
});

describe("reminders", () => {
  const deadline = "2026-10-20T21:59:00Z";
  const text = (now: string) => remindOcMessage("description", "Pub quiz", "oc@esnmesa.org", "https://e/events/e1", deadline, [], false, Date.parse(now)).text;
  it("before the deadline: when it is due; after it: that it is late, not that it will be", () => {
    expect(text("2026-10-18T10:00:00Z")).toBe(
      "✍️ <users/oc@esnmesa.org> A reminder: please write the description of *Pub quiz*.\nDue *Tue, 20 Oct 2026, 23:59* – after that it is late and the Events team decides whether the event still runs."
    );
    expect(text("2026-10-22T10:00:00Z")).toContain("It was due *Tue, 20 Oct 2026, 23:59*. It is late now");
  });
});

describe("what the fakes refuse, as Google does (lib/google/rules.ts)", () => {
  const card = (widget: object) => ({ fallback: "x", card: { header: { title: "Quiz" }, sections: [{ widgets: [widget] }] } });
  it("messages", () => {
    expect(() => checkMessage("")).toThrow("empty");
    expect(() => checkMessage("ü".repeat(16_001))).toThrow("32,000 bytes");
    expect(() => checkMessage("Hi <users/Olga Organiser>")).toThrow("mention");
    expect(() => checkMessage("Hi", "client-Übung")).toThrow("message id");
  });
  it("cards", () => {
    expect(() => checkCard(card({ decoratedText: { text: "ok", startIcon: { materialIcon: { name: "event" } } } }))).not.toThrow();
    expect(() => checkCard(card({ decoratedText: { text: "" } }))).toThrow("needs text");
    expect(() => checkCard(card({ buttonList: { buttons: [{ text: "Open", onClick: { openLink: { url: "/events/1" } } }] } }))).toThrow("web address");
    expect(() => checkCard(card({ table: {} }))).toThrow('widget "table"');
    expect(() => checkCard({ fallback: "x", card: { header: { title: "" }, sections: [] } })).toThrow("title");
  });
});
