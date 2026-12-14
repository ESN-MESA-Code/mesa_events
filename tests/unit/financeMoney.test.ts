// Actual money and planned balance (round 2026-12-14, lib/financeMoney.ts).
import { describe, expect, it } from "vitest";
import { accountNow, asideLeft, eventsLeft, money, onTheWay, type KnownBalance, type Movement, type PaidClaim, type PlannedEvent } from "@/lib/financeMoney";

const known = (over: Partial<KnownBalance> = {}): KnownBalance => ({ account: "bank", cents: 100000, day: "2026-12-10", createdAt: "2026-12-10T10:00:00Z", importId: null, ...over });
const move = (cents: number, day: string, over: Partial<Movement> = {}): Movement => ({ account: "bank", cents, day, createdAt: "2026-12-12T10:00:00Z", importId: "i2", ...over });

describe("accountNow", () => {
  it("adds what was imported after the latest known balance", () => {
    const a = accountNow("bank", [known({ day: "2026-11-01", cents: 5 }), known()], [move(-2000, "2026-12-11"), move(500, "2026-12-09"), move(99, "2026-12-11", { account: "paypal" })], "2026-12-11");
    expect(a).toMatchObject({ cents: 98000, since: { count: 1, cents: -2000 }, upTo: "2026-12-11" });
  });

  it("counts payments of the balance's own day only when a later import brought them", () => {
    const b = known({ importId: "i1" });
    const own = move(-100, "2026-12-10", { importId: "i1", createdAt: "2026-12-10T10:00:01Z" });
    const later = move(-200, "2026-12-10");
    expect(accountNow("bank", [b], [own, later], null).cents).toBe(99800);
    expect(accountNow("bank", [known()], [own, later], null).cents).toBe(100000);
  });

  it("takes the newer of two balances of the same day, and knows when there is none", () => {
    expect(accountNow("bank", [known(), known({ cents: 7, createdAt: "2026-12-10T12:00:00Z" })], [], null).cents).toBe(7);
    expect(accountNow("bank", [], [move(5, "2026-12-11")], "2026-12-11")).toMatchObject({ cents: null, known: null });
  });
});

describe("eventsLeft", () => {
  const event = (over: Partial<PlannedEvent>): PlannedEvent => ({ id: "e", title: "Trip", day: "2026-12-20", tripBudget: 0, preapproved: 0, budget: 0, spent: 0, claimed: 0, ...over });
  it("is the plan less what was spent and claimed, never below zero", () => {
    expect(eventsLeft([event({ tripBudget: 30000, preapproved: 5000, budget: 100000, spent: 60000, claimed: 12000 })], "2026-12-14")[0]).toMatchObject({ planned: 135000, used: 72000, left: 63000 });
    expect(eventsLeft([event({ budget: 100, spent: 900 })], "2026-12-14")[0]).toMatchObject({ used: 100, left: 0 });
  });
  it("keeps the trip budget for claims: MESA's own payments use up the event's budget only", () => {
    expect(eventsLeft([event({ tripBudget: 20000, spent: 195000 })], "2026-12-14")[0]).toMatchObject({ used: 0, left: 20000 });
    // Claims beyond the trip budget come out of the event's budget.
    expect(eventsLeft([event({ tripBudget: 10000, budget: 50000, claimed: 15000, spent: 20000 })], "2026-12-14")[0]).toMatchObject({ used: 35000, left: 25000 });
  });
  it("lets a plan go a month after the event", () => {
    const rows = [event({ id: "old", day: "2026-11-13", budget: 100 }), event({ id: "recent", day: "2026-11-14", budget: 100 }), event({ id: "unplanned" })];
    expect(eventsLeft(rows, "2026-12-14").map((e) => e.id)).toEqual(["recent"]);
  });
});

describe("asideLeft", () => {
  it("uses up the money set aside per category", () => {
    const line = { semester: "2026-2", categoryId: "m", category: "Merchandise", label: "Hoodies", cents: 40000 };
    const rows = asideLeft([line, { ...line, label: "Stickers", cents: 10000 }, { ...line, categoryId: "o", category: "Office", label: "", cents: 1000 }], (_, id) => (id === "m" ? 15000 : 9999));
    expect(rows).toMatchObject([
      { category: "Merchandise", labels: ["Hoodies", "Stickers"], planned: 50000, used: 15000, left: 35000 },
      { category: "Office", planned: 1000, used: 1000, left: 0 },
    ]);
  });
});

describe("onTheWay", () => {
  const paid = (over: Partial<PaidClaim> = {}): PaidClaim => ({ id: "c", claimantId: "anna", who: "Anna", vendor: "Rewe", cents: 2000, paidOn: "2026-12-12", account: "bank", batchId: null, seen: false, ...over });
  const noted = accountNow("bank", [known()], [], null);
  const imported = accountNow("bank", [known({ importId: "i1" })], [], "2026-12-12");

  it("has claims paid and spending written down after a noted balance", () => {
    const rows = onTheWay([noted], [paid(), paid({ id: "before", paidOn: "2026-12-10" })], [{ id: "x", description: "Bus", cents: 500, day: "2026-12-11", account: "bank" }], []);
    expect(rows.map((r) => r.id)).toEqual(["x", "c"]);
  });

  it("gives transfers three days to reach an imported statement", () => {
    expect(onTheWay([imported], [paid({ id: "a", paidOn: "2026-12-09" }), paid({ id: "b", paidOn: "2026-12-08" }), paid({ id: "s", seen: true })], [], []).map((r) => r.id)).toEqual(["a"]);
  });

  it("knows payouts by their amount, alone or as a batch", () => {
    const batch = [paid({ id: "1", batchId: "b" }), paid({ id: "2", batchId: "b", cents: 3000 })];
    expect(onTheWay([imported], batch, [], [move(-5000, "2026-12-12")])).toEqual([]);
    expect(onTheWay([imported], batch, [], [move(-3000, "2026-12-12")]).map((r) => r.id)).toEqual(["1"]);
    // One transfer per person: Ben's is on the statement, Anna's two claims are not.
    const ben = paid({ id: "3", batchId: "b", claimantId: "ben", cents: 700 });
    expect(onTheWay([imported], [...batch, ben], [], [move(-700, "2026-12-12")]).map((r) => r.id)).toEqual(["1", "2"]);
    expect(onTheWay([imported], [...batch, ben], [], [move(-5000, "2026-12-12")]).map((r) => r.id)).toEqual(["3"]);
  });

  it("takes nothing off an account whose balance is not known", () => {
    expect(onTheWay([accountNow("bank", [], [], null)], [paid()], [], [])).toEqual([]);
  });
});

describe("money", () => {
  it("is actual money less what is promised", () => {
    const m = money({
      accounts: [accountNow("bank", [known()], [], null), accountNow("paypal", [known({ account: "paypal", cents: 20000 })], [], null)],
      boxes: [{ name: "Box", cents: 5000 }],
      claims: [{ id: "c", who: "Anna", vendor: "Rewe", event: "Trip", cents: 2500, approved: false }],
      events: eventsLeft([{ id: "e", title: "Trip", day: "2026-12-20", tripBudget: 30000, preapproved: 0, budget: 0, spent: 0, claimed: 2500 }], "2026-12-14"),
      aside: [],
      onTheWay: [],
    });
    // The claim is part of the trip's budget: € 300 in all, not € 325.
    expect(m).toMatchObject({ actual: 125000, promised: 30000, planned: 95000, bankUnknown: false });
    expect(money({ ...m, accounts: [accountNow("bank", [], [], null)] }).bankUnknown).toBe(true);
  });
});
