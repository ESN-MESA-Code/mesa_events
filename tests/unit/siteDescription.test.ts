import { describe, expect, it } from "vitest";
import { eventDetails, plainDescription, programStep } from "@/lib/site/description";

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
      hook: "a night out", intro: ["One line.", "Another."], program: [{ when: null, text: "Meet" }, { when: null, text: "Dance" }], bring: ["ID card", "Water"],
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
