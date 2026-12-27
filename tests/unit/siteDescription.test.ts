import { describe, expect, it } from "vitest";
import { htmlToText } from "@/lib/site/pretixText";
import { detailsFromText, eventDetails, plainDescription, programStep } from "@/lib/site/description";

describe("an event's description on the website", () => {
  it("splits the plan into times and texts", () => {
    expect(programStep("Saturday: Lindau old town and the harbour")).toEqual({ when: "Saturday", text: "Lindau old town and the harbour" });
    expect(programStep("07:30 meet at the main station")).toEqual({ when: "07:30", text: "Meet at the main station" });
    expect(programStep("19:00-20:30 – dinner")).toEqual({ when: "19:00–20:30", text: "Dinner" });
    expect(programStep("Day 2: hike")).toEqual({ when: "Day 2", text: "Hike" });
  });
  it("leaves lines whole that only sound like a time", () => {
    for (const line of ["Movie at 20:30", "Sunday brunch at the office", "4 bars in Schwabing", "Day trip to the lake"]) expect(programStep(line)).toEqual({ when: null, text: line });
  });
  it("cleans every field the way the template does", () => {
    const d = eventDetails({
      hook: "Are you ready for a night out?! 🎉", intro: "One\nline.\n\nAnother.", program: "• Meet\n- Dance", bring: "ID card\n\nwater",
      importantHeading: "⚠️ LATECOMERS", important: "We leave on time.", weather: true, closing: "We can’t wait to dance with you ✨", priceNote: "(drinks included)",
    })!;
    expect(d).toEqual({
      hook: "a night out", intro: ["One line.", "Another."], program: [{ when: null, text: "Meet" }, { when: null, text: "Dance" }], bring: ["ID card", "Water"], links: [],
      important: { title: "Latecomers", items: ["We leave on time."] }, weather: true, closing: "dance with you", priceNote: "drinks included",
    });
  });
  it("is null without any content", () => {
    for (const raw of [null, "x", {}, { weather: true }, { intro: "  " }]) expect(eventDetails(raw)).toBeNull();
  });
  it("drops the Chat markers from the published text", () => {
    expect(plainDescription("*TITLE*\n\nText 2 * 3\n*🗺️ THE PLAN*\n→ a")).toBe("TITLE\n\nText 2 * 3\n🗺️ THE PLAN\n→ a");
  });
});

describe("detailsFromText: the pretix text laid out like the fields (round 2026-12-19)", () => {
  const text = [
    "🗓️ Monday, 21 December 2026\n⏰ 19:00\n📍 Boulderwelt Ost\n💸 €11.90",
    "Dear Internationals,",
    "Are you ready for Bouldering? 🎉",
    "Join us for an exciting evening of bouldering.",
    "🤔 WHAT DOES THE EVENT LOOK LIKE?\n- We meet at 19:00.\n- We climb together",
    "🎒 WHAT SHOULD I BRING?\n- Sportswear\n- Water bottle",
    "⚠️ IMPORTANT\n- Bring your student ID",
    "We can’t wait to climb with you! ✨",
    "With lots of love,\nTeam ESN MESA\n#MESAlovesYOU",
  ].join("\n\n");

  it("finds hook, intro, plan, bring along, notes and closing; drops the fact lines, greeting and signature", () => {
    const d = detailsFromText(text)!;
    expect(d.hook).toBe("Bouldering");
    expect(d.intro).toEqual(["Join us for an exciting evening of bouldering."]);
    expect(d.program.map((s) => s.text)).toEqual(["We meet at 19:00.", "We climb together"]);
    expect(d.bring).toEqual(["Sportswear", "Water bottle"]);
    expect(d.important).toEqual({ title: "Important", items: ["Bring your student ID"] });
    expect(d.closing).toBe("climb with you");
  });

  it("keeps text without headings as plain paragraphs (null)", () => {
    expect(detailsFromText("Just come by.\n\nSee you there.")).toBeNull();
    expect(detailsFromText(null)).toBeNull();
  });
});

it("named links are kept apart, from the fields and from a pretix text", () => {
  const links = [{ label: "Route", url: "https://www.komoot.com/tour/1" }];
  expect(eventDetails({ links: "Route | https://www.komoot.com/tour/1\nBad | javascript:alert(1)" })?.links).toEqual(links);
  expect(detailsFromText("🎒 BRING ALONG\n• Water\n\n🔗 LINKS\n• Route: https://www.komoot.com/tour/1")).toMatchObject({ bring: ["Water"], links, important: null });
  expect(detailsFromText(htmlToText("<p>🔗 LINKS<br>• <a href=\"https://www.komoot.com/tour/1\">Route</a></p>"))?.links).toEqual(links);
  expect(plainDescription("• <https://www.komoot.com/tour/1|Route>")).toBe("• Route: https://www.komoot.com/tour/1");
});
