import { describe, expect, it } from "vitest";
import { sugarReminder } from "@/lib/sugar/reminder";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

describe("Home's sugar reminder", () => {
  it("reminds after two weeks without a note, or when there was never one", () => {
    expect(sugarReminder(daysAgo(14), 3, NOW)).toContain("2 weeks ago");
    expect(sugarReminder(daysAgo(40), 3, NOW)).toContain("5 weeks ago");
    expect(sugarReminder(null, 3, NOW)).toContain("haven't thanked anyone yet");
  });
  it("stays away after a recent note while something else is to do", () => {
    expect(sugarReminder(daysAgo(13), 1, NOW)).toBeNull();
    expect(sugarReminder(daysAgo(0), 1, NOW)).toBeNull();
  });
  it("shows with an empty to-do list, whenever the last note was", () => {
    expect(sugarReminder(daysAgo(0), 0, NOW)).toContain("Nothing else to do");
  });
});
