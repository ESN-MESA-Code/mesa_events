// The event's playbook (2026-12-21): prep dates follow the event's day in
// Berlin, the lists carry over unticked, receipts become material
// suggestions, stored rows are read tolerantly.
import { describe, expect, it } from "vitest";
import { announcedDaysBefore, carryOver, coerceDebrief, coercePlaybook, hasContent, hasLessons, leadLabel, materialSuggestions, prepDueDate, prepState } from "@/lib/playbook";

// 19:00 in Berlin on Fri 15 Jan 2027 (CET).
const START = "2027-01-15T18:00:00Z";

describe("prep dates", () => {
  it("counts back from the event's day in Berlin", () => {
    expect(prepDueDate(START, 0)).toBe("2027-01-15");
    expect(prepDueDate(START, 1)).toBe("2027-01-14");
    expect(prepDueDate(START, 14)).toBe("2027-01-01");
    // 00:30 in Berlin is still the 16th though it is the 15th in UTC.
    expect(prepDueDate("2027-01-15T23:30:00Z", 0)).toBe("2027-01-16");
  });

  it("says done, late, now or later", () => {
    const step = { task: "Book", lead_days: 14, done: false };
    expect(prepState(step, START, "2026-12-20")).toBe("later");
    expect(prepState(step, START, "2026-12-30")).toBe("now");
    expect(prepState(step, START, "2027-01-01")).toBe("now");
    expect(prepState(step, START, "2027-01-02")).toBe("late");
    expect(prepState({ ...step, done: true }, START, "2027-01-02")).toBe("done");
  });

  it("names lead times", () => {
    expect(leadLabel(0)).toBe("On the day");
    expect(leadLabel(14)).toBe("2 weeks before");
    expect(leadLabel(35)).toBe("5 weeks before");
    expect(leadLabel(5)).toBe("5 days before");
  });
});

describe("stored playbooks", () => {
  it("reads odd JSON without failing and drops empty rows", () => {
    const p = coercePlaybook({
      materials: [{ name: "Tags", qty: "40", ready: true }, { name: "  " }, "x", null],
      prep: [{ task: "Book", lead_days: 999 }, { task: "" }],
    });
    expect(p.materials).toEqual([{ name: "Tags", qty: "40", note: "", ready: true }]);
    expect(p.prep).toEqual([{ task: "Book", lead_days: 180, done: false }]);
  });

  it("reads the debrief from a report row: could_be_better is what went wrong, odd verdicts dropped", () => {
    expect(coerceDebrief(null)).toBeNull();
    const d = coerceDebrief({ verdict: "maybe", went_well: "Good", could_be_better: "Too loud", goals_reached: false, helpers_recommended: 2 })!;
    expect(d).toMatchObject({ verdict: null, went_well: "Good", went_wrong: "Too loud", goals_reached: false, helpers_recommended: 2, recommendations: "" });
    expect(coerceDebrief({ verdict: "again" })!.verdict).toBe("again");
  });

  it("knows when a run left something: lists or a debrief", () => {
    const lists = coercePlaybook({ materials: [{ name: "Tags" }] });
    expect(hasContent(lists)).toBe(true);
    expect(hasContent(coercePlaybook(null))).toBe(false);
    expect(hasLessons({ playbook: coercePlaybook(null), debrief: null })).toBe(false);
    expect(hasLessons({ playbook: coercePlaybook(null), debrief: coerceDebrief({ went_well: "x" }) })).toBe(true);
    expect(hasLessons({ playbook: lists, debrief: null })).toBe(true);
    expect(hasLessons({ playbook: coercePlaybook({ notes: " key at the desk " }), debrief: null })).toBe(true);
    expect(hasContent(coercePlaybook({ notes: "  " }))).toBe(false);
  });

  it("carries the lists over with nothing ticked", () => {
    const from = coercePlaybook({ materials: [{ name: "Tags", ready: true }], prep: [{ task: "Book", lead_days: 7, done: true }] });
    expect(carryOver(from)).toEqual({ materials: [{ name: "Tags", qty: "", note: "", ready: false }], prep: [{ task: "Book", lead_days: 7, done: false }] });
  });
});

describe("facts", () => {
  it("suggests purchases not on the list yet, without allowances or duplicates", () => {
    const purchases = [
      { vendor: "Müller", what: "Name tags", cents: 450, kind: "further_expenses" },
      { vendor: "Rewe", what: "", cents: 2300, kind: "ancillary" },
      { vendor: "DB", what: "Train", cents: 1900, kind: "travel_accommodation" },
      { vendor: "Müller", what: "name tags", cents: 300, kind: "further_expenses" },
      { vendor: "Edeka", what: "Cups", cents: 300, kind: "ancillary" },
    ];
    expect(materialSuggestions(purchases, [{ name: "Cups", qty: "", note: "", ready: false }])).toEqual([
      { name: "Name tags", note: "bought at Müller" },
      { name: "Rewe", note: "" },
    ]);
  });

  it("counts how early the description went out", () => {
    expect(announcedDaysBefore({ description_published_at: "2027-01-01T18:00:00Z" }, START)).toBe(14);
    expect(announcedDaysBefore({ description_published_at: null }, START)).toBeNull();
  });
});
