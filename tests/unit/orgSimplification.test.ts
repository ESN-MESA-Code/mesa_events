// Round 2026-12-19: office hour / Stammtisch duties and membership, the
// pretix text on the website, the backup's readable files and its pruning,
// and the checklist's budget step.
import { describe, expect, it } from "vitest";
import { MEMBERSHIP_RULE, dutyActions, dutyGaps, membershipProgress, type DutySlot } from "@/lib/duties";
import { htmlToText, pretixWidgetUrl } from "@/lib/site/pretixText";
import { toCsv } from "@/lib/backup/readable";
import { backupsToRemove } from "@/lib/backup/store";
import { costTotal, parseEuro } from "@/lib/eventPlanning";

const NOW = Date.parse("2026-12-19T12:00:00Z");
const HOUR = 3_600_000;
const slot = (over: Partial<DutySlot> = {}): DutySlot =>
  ({ id: "s", kind: "office_hour", title: "Office hour", startsAt: new Date(NOW + 72 * HOUR).toISOString(), endsAt: null, location: "", helpersNeeded: 1, oc: [], helpers: [], ...over }) as DutySlot;

describe("duties", () => {
  it("a newbie only helps; a member may be OC", () => {
    expect(dutyActions(slot(), "me", true, NOW)).toMatchObject({ takeOc: false, takeHelper: true, drop: false, mine: null });
    expect(dutyActions(slot(), "me", false, NOW)).toMatchObject({ takeOc: true, takeHelper: true });
  });

  it("no OC slot once someone has it, no helper slot once full", () => {
    const full = slot({ oc: [{ id: "x", name: "X" }], helpers: [{ id: "y", name: "Y" }] });
    expect(dutyActions(full, "me", false, NOW)).toMatchObject({ takeOc: false, takeHelper: false });
    expect(dutyGaps(full)).toEqual({ oc: false, helpers: 0 });
    expect(dutyGaps(slot({ helpersNeeded: 2 }))).toEqual({ oc: true, helpers: 2 });
    // At least one helper even when the kind asks for none.
    expect(dutyGaps(slot({ helpersNeeded: 0 }))).toEqual({ oc: true, helpers: 1 });
  });

  it("dropping out: until 48 hours before, never after the start", () => {
    const mine = { helpers: [{ id: "me", name: "Me" }] };
    expect(dutyActions(slot(mine), "me", true, NOW)).toMatchObject({ mine: "helper", drop: true, tooLateToDrop: false });
    const soon = slot({ ...mine, startsAt: new Date(NOW + 47 * HOUR).toISOString() });
    expect(dutyActions(soon, "me", true, NOW)).toMatchObject({ drop: false, tooLateToDrop: true });
    const past = slot({ ...mine, startsAt: new Date(NOW - HOUR).toISOString() });
    expect(dutyActions(past, "me", true, NOW)).toMatchObject({ drop: false, tooLateToDrop: false, takeHelper: false });
  });

  it("membership: 5 events and 1 duty per semester", () => {
    expect(MEMBERSHIP_RULE).toEqual({ events: 5, duties: 1 });
    const need = { eventsNeeded: 5, dutiesNeeded: 1 };
    expect(membershipProgress({ ...need, events: 3, duties: 0 })).toEqual({ met: false, eventsLeft: 2, dutiesLeft: 1, text: "3 of 5 events · 0 of 1 office hour or Stammtisch duty" });
    expect(membershipProgress({ ...need, events: 7, duties: 2 })).toMatchObject({ met: true, eventsLeft: 0, dutiesLeft: 0, text: "5 of 5 events · 1 of 1 office hour or Stammtisch duty" });
    expect(membershipProgress({ ...need, events: 5, duties: 0 }).met).toBe(false);
  });
});

describe("the pretix text on the website", () => {
  const env = { PRETIX_URL: "https://pretix.eu", PRETIX_ORGANIZER: "esnmesa" };

  it("reads only the organisation's own pretix event pages", () => {
    expect(pretixWidgetUrl("https://pretix.eu/esnmesa/rafting-26/", env)).toBe("https://pretix.eu/esnmesa/rafting-26/widget/product_list");
    expect(pretixWidgetUrl("https://pretix.eu/esnmesa/rafting-26/redeem?x=1", env)).toBe("https://pretix.eu/esnmesa/rafting-26/widget/product_list");
    for (const bad of [null, "", "not a url", "http://pretix.eu/esnmesa/x/", "https://evil.example/esnmesa/x/", "https://pretix.eu/other/x/", "https://pretix.eu/esnmesa/", "https://pretix.eu/esnmesa/../x/"]) {
      expect(pretixWidgetUrl(bad, env), String(bad)).toBeNull();
    }
    // Without an organiser set, any organiser on the pretix host.
    expect(pretixWidgetUrl("https://pretix.eu/other/x/", { PRETIX_URL: "https://pretix.eu" })).toBe("https://pretix.eu/other/x/widget/product_list");
    // A self-hosted pretix under a path.
    expect(pretixWidgetUrl("https://tickets.example/pretix/esnmesa/x/", { PRETIX_URL: "https://tickets.example/pretix/" })).toBe("https://tickets.example/pretix/esnmesa/x/widget/product_list");
  });

  it("turns pretix's HTML into plain paragraphs, lists and links", () => {
    const html = `<p>Join us for <strong>rafting</strong> &amp; a BBQ!</p><ul><li>Bus</li><li>Lunch</li></ul><p>More: <a href="https://esnmesa.org/rafting">our page</a><br>See you&nbsp;there &euro;</p><script>alert(1)</script>`;
    expect(htmlToText(html)).toBe("Join us for rafting & a BBQ!\n\n• Bus\n• Lunch\n\nMore: our page (https://esnmesa.org/rafting)\nSee you there €");
    expect(htmlToText(`<a href="javascript:alert(1)">click</a>`)).toBe("click");
    expect(htmlToText("&#x1F600; &#128512; &#0;")).toBe("😀 😀");
  });
});

describe("backups", () => {
  it("CSV: RFC 4180, every column, no formulas", () => {
    const csv = toCsv([{ a: 'He said "hi"', b: 1 }, { a: "=HYPERLINK(1)", c: { x: 1 } }, { a: "line\nbreak", b: null }]);
    expect(csv).toBe('a,b,c\r\n"He said ""hi""",1,\r\n\'=HYPERLINK(1),,"{""x"":1}"\r\n"line\nbreak",,\r\n');
    expect(toCsv([], ["x", "y"])).toBe("x,y\r\n");
  });

  it("keeps 30 days of daily backups and the first of each month for a year", () => {
    const days = ["2025-11-01", "2025-12-01", "2025-12-15", "2026-01-03", "2026-10-02", "2026-10-30", "2026-11-01", "2026-11-18", "2026-11-19", "2026-11-20", "2026-12-01", "2026-12-18"];
    expect(backupsToRemove(days, "2026-12-19").sort()).toEqual(["2025-11-01", "2025-12-15", "2026-10-30", "2026-11-18"]);
  });
});

describe("budgets", () => {
  it("parses euro amounts and adds up costs", () => {
    expect(parseEuro("12,50")).toBe(1250);
    expect(parseEuro("7")).toBe(700);
    expect(parseEuro(" €12.5 ")).toBe(1250);
    expect(parseEuro("")).toBeNull();
    expect(parseEuro("abc")).toBeNaN();
    expect(parseEuro("1.234,5")).toBeNaN();
    expect(costTotal([{ label: "Bus", amount_cents: 45000 }, { label: "Food", amount_cents: 1250 }])).toBe(46250);
  });
});
