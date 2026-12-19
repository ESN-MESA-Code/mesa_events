// Round 2026-12-19: office hour / Stammtisch duties and membership, the
// pretix text on the website, the backup's readable files and its pruning,
// and the checklist's budget step.
import { describe, expect, it } from "vitest";
import { MEMBERSHIP_RULE, dutyActions, dutyGaps, membershipProgress, type DutySlot } from "@/lib/duties";
import { htmlToText, parseEventTimes, parseWidget, pretixDifferences, pretixPriceLabel, pretixWidgetUrl, textToHtml, withPretix, type PretixPage } from "@/lib/site/pretixText";
import { withPretixText } from "@/lib/esn/api";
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

describe("the linked pretix page wins (shop on tickets.esn-germany.de)", () => {
  it("reads ESN MESA's own shop by default, nothing else", () => {
    expect(pretixWidgetUrl("https://tickets.esn-germany.de/esnmesamunich/board-games-ws26-6/", {})).toBe("https://tickets.esn-germany.de/esnmesamunich/board-games-ws26-6/widget/product_list");
    expect(pretixWidgetUrl("https://tickets.esn-germany.de/esnmunich/x/", {})).toBeNull();
    expect(pretixWidgetUrl("https://pretix.eu/esnmesamunich/x/", {})).toBeNull();
  });

  // Shaped like the real widget answer of a past MESA event (2026-12-16).
  const widget = {
    name: "Candle Craft Night",
    frontpage_text: "<p>📅 Wednesday, 16 December 2026<br>\n⏰ 18:30</p>\n<p>Dear internationals,</p>",
    location: "<p>Schellingstraße 3</p>",
    items_by_category: [{ items: [{ name: "Regular Ticket", price: { gross: "3.50" }, avail: [100, null] }, { name: "ESNcard", price: { gross: "2.50" }, avail: [100, null] }] }],
    error: "The booking period for this event is over.",
    waiting_list_enabled: false,
  };

  it("takes text, place, prices and pretix's booking note from the widget", () => {
    expect(parseWidget(widget)).toEqual({
      name: "Candle Craft Night",
      location: "Schellingstraße 3",
      text: "📅 Wednesday, 16 December 2026\n⏰ 18:30\n\nDear internationals,",
      pricesCents: [250, 350],
      soldOut: false,
      waitingList: false,
      closedMessage: "The booking period for this event is over.",
    });
    const gone = { items_by_category: [{ items: [{ price: { gross: "5" }, avail: [0, 0] }, { variations: [{ price: { gross: "7" }, avail: [10, 0] }] }] }], waiting_list_enabled: true };
    expect(parseWidget(gone)).toMatchObject({ pricesCents: [500, 700], soldOut: true, waitingList: true, closedMessage: null, text: null });
    expect(parseWidget({})).toMatchObject({ pricesCents: [], soldOut: false });
  });

  it("takes the exact start from the event page's schema.org data", () => {
    const html = `<script type="application/ld+json">{"@context":"http://schema.org","@type":"Event","name":"Candle Craft Night","startDate":"2026-12-16T17:30:00+00:00"}</script>`;
    expect(parseEventTimes(html)).toEqual({ startsAt: "2026-12-16T17:30:00.000Z", endsAt: null });
    expect(parseEventTimes("<script type=\"application/ld+json\">nope</script>")).toEqual({ startsAt: null, endsAt: null });
  });

  const page: PretixPage = { url: "https://tickets.esn-germany.de/esnmesamunich/x/", name: "X", startsAt: "2026-12-16T17:30:00.000Z", endsAt: null, location: "Schellingstraße 3", text: "Dear internationals, see you!", pricesCents: [250, 350], soldOut: false, waitingList: false, closedMessage: null };

  it("the website: pretix's start, place and lowest price win; the end moves along", () => {
    const app = { startsAt: "2026-12-16T18:00:00.000Z", endsAt: "2026-12-16T21:00:00.000Z", location: "Room 101", priceCents: 300, priceTba: false, title: "kept" };
    expect(withPretix(app, page)).toEqual({ ...app, startsAt: "2026-12-16T17:30:00.000Z", endsAt: "2026-12-16T20:30:00.000Z", location: "Schellingstraße 3", priceCents: 250 });
    expect(withPretix(app, null)).toBe(app);
    expect(withPretix({ ...app, priceCents: null, priceTba: true }, { ...page, pricesCents: [] })).toMatchObject({ priceCents: null, priceTba: true });
    expect([pretixPriceLabel([250, 350]), pretixPriceLabel([0]), pretixPriceLabel([0, 500]), pretixPriceLabel([400]), pretixPriceLabel([])]).toEqual(["€ 2.50 – € 3.50", "Free", "Free – € 5.00", "€ 4.00", null]);
  });

  it("tells Comms where pretix and the app disagree – and nothing when they agree", () => {
    const fmt = (iso: string) => iso.slice(0, 16);
    expect(pretixDifferences({ startsAt: "2026-12-16T17:30:00Z", priceCents: 250, approvedText: "Dear internationals – see you!! 🎉" }, page, fmt)).toEqual([]);
    expect(pretixDifferences({ startsAt: "2026-12-17T17:30:00Z", priceCents: 300, approvedText: "Another text" }, page, fmt).map((d) => d.field)).toEqual(["date", "price", "text"]);
    expect(pretixDifferences({ startsAt: "2026-12-17T17:30:00Z", priceCents: 300, approvedText: null }, null, fmt).map((d) => d.field)).toEqual(["unreadable"]);
  });

  it("ESN Activities gets pretix's text (escaped) and link; the description stays without pretix", async () => {
    expect(textToHtml("A & B\nline\n\n<b>x</b>")).toBe("<p>A &amp; B<br>line</p><p>&lt;b&gt;x&lt;/b&gt;</p>");
    const data = { description: "<p>app</p>", link: "", missing: [] } as never;
    const url = "https://tickets.esn-germany.de/esnmesamunich/x/";
    const fake = (async (u: string) => new Response(u.endsWith("product_list") ? JSON.stringify({ frontpage_text: "<p>From pretix</p>" }) : "<html></html>")) as typeof fetch;
    expect(await withPretixText(data, url, fake)).toMatchObject({ description: "<p>From pretix</p>", link: url });
    const down = (async () => new Response("", { status: 503 })) as typeof fetch;
    expect(await withPretixText(data, url, down)).toMatchObject({ description: "<p>app</p>", link: url });
    expect(await withPretixText(data, null, fake)).toBe(data);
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
