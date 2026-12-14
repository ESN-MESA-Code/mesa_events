import { describe, expect, it } from "vitest";
import { addMonths, buildMonth, firstPick, lastDay, monthName, monthRange, type MonthEvent } from "@/lib/site/month";

const ev = (id: string, startsAt: string, endsAt: string | null = null): MonthEvent => ({ id, slug: id, title: id, startsAt, endsAt, family: "party", status: "upcoming", priceCents: 0, priceTba: false });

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
    const on = (id: string) => weeks.flatMap((w) => w.days).filter((d) => d.events.includes(id)).map((d) => d.date);
    expect(on("late")).toEqual(["2026-10-25"]);
    expect(on("winter")).toEqual(["2026-10-26"]);
  });

  it("joins a week's stars in the order they happen, at changing heights inside the row", () => {
    const [, , week] = buildMonth("2026-12", [ev("c", "2026-12-18T18:00:00Z"), ev("a", "2026-12-14T18:00:00Z"), ev("b1", "2026-12-16T10:00:00Z"), ev("b2", "2026-12-16T18:00:00Z")], "2026-12-14");
    expect(week!.stars.map((s) => s.id)).toEqual(["a", "b1", "b2", "c"]);
    const xs = week!.line.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    for (const s of week!.stars) {
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(100);
    }
    expect(Math.sign(week!.line[1]!.y - week!.line[0]!.y)).toBe(-Math.sign(week!.line[2]!.y - week!.line[1]!.y));
  });

  it("trails a trip over its days, into the next week and the next month, but not a night out", () => {
    expect(lastDay(ev("party", "2026-12-18T21:00:00Z", "2026-12-19T03:00:00Z"))).toBe("2026-12-18");
    const trip = ev("trip", "2026-12-12T07:00:00Z", "2026-12-14T18:00:00Z");
    const weeks = buildMonth("2026-12", [trip], "2026-12-01");
    const [a, b] = [weeks[1]!, weeks[2]!];
    expect(a.stars).toMatchObject([{ id: "trip", continued: false }]);
    expect(a.stars[0]!.trail).toBeGreaterThan(90);
    expect(b.stars).toMatchObject([{ id: "trip", continued: true, x: 0 }]);
    expect(b.line).toEqual([]);
    expect(b.days[0]).toMatchObject({ events: ["trip"], starts: [] });
    const over = buildMonth("2027-01", [ev("ny", "2026-12-30T07:00:00Z", "2027-01-02T18:00:00Z")], "2026-12-01");
    expect(over[0]!.stars).toMatchObject([{ id: "ny", continued: true }]);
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
