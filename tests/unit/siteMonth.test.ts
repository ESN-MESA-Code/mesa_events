import { describe, expect, it } from "vitest";
import { addMonths, buildMonth, firstPick, lastDay, monthName, monthRange } from "@/lib/site/month";

const ev = (id: string, startsAt: string, endsAt: string | null = null) => ({ id, startsAt, endsAt });

describe("the month calendar", () => {
  it("is a Monday-first grid holding every day of the month once", () => {
    const weeks = buildMonth("2026-12", [], "2026-12-14");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]!.days[0]!.date).toBe("2026-11-30");
    const days = weeks.flatMap((w) => w.days);
    expect(days.filter((d) => d.inMonth).map((d) => d.day)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(days.filter((d) => d.today).map((d) => d.date)).toEqual(["2026-12-14"]);
    // February 2027 starts on a Monday and fills exactly four weeks.
    expect(buildMonth("2027-02", [], "2026-12-14")).toHaveLength(4);
  });

  it("puts events on their Munich day, also around midnight and when the clocks change", () => {
    const weeks = buildMonth("2026-10", [ev("late", "2026-10-24T22:30:00Z"), ev("winter", "2026-10-25T23:30:00Z")], "2026-10-01");
    const on = (id: string) => weeks.flatMap((w) => w.bars.filter((b) => b.id === id).map((b) => w.days[b.col]!.date));
    expect(on("late")).toEqual(["2026-10-25"]);
    expect(on("winter")).toEqual(["2026-10-26"]);
  });

  it("stacks the events of a day by time, longer ones on top, and reuses free lanes", () => {
    const [, , week] = buildMonth(
      "2026-12",
      [ev("evening", "2026-12-16T18:00:00Z"), ev("morning", "2026-12-16T08:00:00Z"), ev("trip", "2026-12-16T09:00:00Z", "2026-12-17T18:00:00Z"), ev("fri", "2026-12-18T18:00:00Z")],
      "2026-12-14"
    );
    expect(week!.bars).toEqual([
      { id: "trip", col: 2, span: 2, lane: 0, continued: false },
      { id: "morning", col: 2, span: 1, lane: 1, continued: false },
      { id: "evening", col: 2, span: 1, lane: 2, continued: false },
      { id: "fri", col: 4, span: 1, lane: 0, continued: false },
    ]);
  });

  it("carries a trip into the next week and the next month, but not a night out", () => {
    expect(lastDay(ev("party", "2026-12-18T21:00:00Z", "2026-12-19T03:00:00Z"))).toBe("2026-12-18");
    const weeks = buildMonth("2026-12", [ev("trip", "2026-12-12T07:00:00Z", "2026-12-14T18:00:00Z")], "2026-12-01");
    expect(weeks[1]!.bars).toMatchObject([{ id: "trip", col: 5, span: 2, continued: false }]);
    expect(weeks[2]!.bars).toMatchObject([{ id: "trip", col: 0, span: 1, continued: true }]);
    const ny = ev("ny", "2026-12-30T07:00:00Z", "2027-01-02T18:00:00Z");
    expect(buildMonth("2026-12", [ny], "2026-12-01")[4]!.bars).toMatchObject([{ col: 2, span: 2, continued: false }]);
    expect(buildMonth("2027-01", [ny], "2026-12-01")[0]!.bars).toMatchObject([{ col: 4, span: 2, continued: true }]);
  });

  it("offers every month from the first to the last event, and the current one", () => {
    expect(monthRange([ev("x", "2027-02-03T18:00:00Z")], "2026-12-14")).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(monthRange([ev("x", "2026-10-03T18:00:00Z")], "2026-12-14")).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(monthName("2026-12")).toEqual({ name: "December", year: "2026" });
  });

  it("shows the next event first, or the last one of a month gone by", () => {
    const list = [ev("old", "2026-12-02T18:00:00Z"), ev("next", "2026-12-15T18:00:00Z"), ev("later", "2026-12-20T18:00:00Z")];
    expect(firstPick(list, "2026-12-14")).toBe("next");
    expect(firstPick(list, "2027-03-01")).toBe("later");
    expect(firstPick([], "2026-12-14")).toBeNull();
  });
});
