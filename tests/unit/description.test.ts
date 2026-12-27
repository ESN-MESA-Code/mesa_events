// The description template ported from the Apps Script bot: normalisers,
// rendering, the 4,096-character limit, TBA, validation, ESN fields, search.
import { describe, expect, it } from "vitest";
import {
  changedSteps,
  CONFIG,
  applyEsnDefaults,
  bullets,
  coerceFields,
  countSentences,
  descriptionLength,
  descriptionLinks,
  joinLinks,
  splitLinks,
  emptyFields,
  formatLongDate,
  formatPrice,
  fromTemplate,
  nextSeriesText,
  seriesTextChanges,
  importantHeading,
  lengthError,
  normalizeClosing,
  normalizeHook,
  normalizeTime,
  paragraph,
  plainLinks,
  renderDescription,
  renderLines,
  splitUrls,
  splitPriceText,
  textFor,
  validateAll,
  validateStep,
  type DescriptionFields,
} from "@/lib/description/template";
import { searchAlternatives, searchEntry, searchFold, searchStem, searchTemplates, searchWords } from "@/lib/description/search";

const filled = (over: Partial<DescriptionFields> = {}): DescriptionFields => ({
  ...emptyFields("Pub Quiz"),
  dateIso: "2025-09-29",
  time: "19.30",
  venue: "LMU Main Building",
  price: "9,5",
  priceNote: "ESNcard holders € 7.50",
  hook: "Are you ready for a night of trivia?! 🎉",
  intro: "Test your knowledge in teams.\nPrizes for the best three teams!",
  program: "- Teams of four\n2. Six rounds",
  bring: "Good mood 😄\nWater 💧",
  closing: "We can't wait to see you there! ✨",
  esnType: "10",
  esnObjectives: "413,426",
  esnGoal: "Bring international and local students together over a fun quiz night.",
  ...over,
});

describe("normalisers (README table of the bot)", () => {
  it.each([
    ["19:30", "19:30"],
    ["19.30", "19:30"],
    ["1930", "19:30"],
    ["19h30", "19:30"],
    ["7:30pm", "19:30"],
    ["7 pm", "19:00"],
    ["19 Uhr", "19:00"],
    ["19:30-22:00", "19:30 – 22:00"],
    ["19:30 bis 22", "19:30 – 22:00"],
    ["tba", "TBA"],
    ["To be announced", "TBA"],
  ])("time %s → %s", (raw, value) => {
    expect(normalizeTime(raw)).toEqual({ value });
  });

  it.each(["", "25:00", "19:75", "13pm", "evening", "1-2-3"])("time %j is an error", (raw) => {
    expect(normalizeTime(raw).error).toBeTruthy();
  });

  it.each([
    ["9,5", "", "€ 9.50"],
    ["€9.50", "", "€ 9.50"],
    ["9.50 EUR", "", "€ 9.50"],
    ["0", "", "FREE"],
    ["free", "", "FREE"],
    ["kostenlos", "", "FREE"],
    ["tba", "", "TBA"],
    ["???", "", "TBA"],
    ["12", "(ESNcard 10)", "€ 12.00 (ESNcard 10)"],
    ["12", "ESNcard 10", "€ 12.00 (ESNcard 10)"],
  ])("price %s / %s → %s", (raw, note, value) => {
    expect(formatPrice(raw, note)).toEqual({ value });
  });

  it.each(["", "ten euros", "9.999", "-3"])("price %j is an error", (raw) => {
    expect(formatPrice(raw, "").error).toBeTruthy();
  });

  // The ESNcard price from the pricing, then one note – free or not (round 2026-12-20).
  it.each([
    ["9.50", "7.50", "", "€ 9.50 · ESNcard € 7.50"],
    ["9.50", "7.50", "drinks included", "€ 9.50 · ESNcard € 7.50 (drinks included)"],
    ["9.50", "", "drinks included", "€ 9.50 (drinks included)"],
    ["free", "", "snacks included", "FREE (snacks included)"],
    ["free", "5", "", "FREE"],
  ])("price %s, ESNcard %j, note %j → %s", (raw, card, note, value) => {
    expect(formatPrice(raw, note, card)).toEqual({ value });
  });

  it("an ESNcard price that is not an amount is an error", () => {
    expect(formatPrice("9.50", "", "cheap").error).toMatch(/ESNcard price/);
  });

  it("hook and closing accept the full sentence or just the core", () => {
    expect(normalizeHook("Are you ready for X?! 🎉")).toBe("X");
    expect(normalizeHook("X")).toBe("X");
    expect(normalizeClosing("We can't wait to X ✨")).toBe("X");
    expect(normalizeClosing("We can’t wait to see you!")).toBe("see you!");
  });

  it("bullets drop typed markers; paragraphs join wrapped lines", () => {
    expect(bullets("- a\n* b\n• c\n1. d\n2) e\n\n  f  ")).toEqual(["a", "b", "c", "d", "e", "f"]);
    // Several pasted on one line (production test 2026-12-24).
    expect(bullets("good things • good mood")).toEqual(["good things", "good mood"]);
    expect(bullets("→ have fun → more fun")).toEqual(["have fun", "more fun"]);
    expect(paragraph("one\ntwo\n\nthree")).toBe("one two\n\nthree");
    expect(countSentences("One. Two! Three?")).toBe(3);
  });

  it("the important heading is in capitals with a default", () => {
    expect(importantHeading(filled({ importantHeading: "⚠️ meeting point" }))).toBe("MEETING POINT");
    expect(importantHeading(filled())).toBe(CONFIG.DEFAULT_IMPORTANT_HEADING);
  });

  it("long dates", () => {
    expect(formatLongDate("2025-09-29")).toBe("Monday, 29 September 2025");
    expect(formatLongDate("2025-02-30")).toBeNull();
    expect(formatLongDate("29.09.2025")).toBeNull();
  });

  it("splits a formatted price back", () => {
    expect(splitPriceText("€ 9.50 (ESNcard € 7.50)")).toEqual({ price: "€ 9.50", priceNote: "ESNcard € 7.50" });
  });
});

describe("rendering the house template", () => {
  it("renders exactly the house template (layout B, round 2026-11-08)", () => {
    const r = renderDescription(filled({ importantHeading: "meeting point", important: "Main entrance", weather: true }));
    expect(r.chat).toBe(
      [
        "*PUB QUIZ*",
        "",
        "🗓️ Monday, 29 September 2025",
        "⏰ 19:30",
        "📍 LMU Main Building",
        "💸 € 9.50 (ESNcard holders € 7.50)",
        "",
        "Dear Internationals,",
        "",
        "are you ready for a night of trivia? 🎉",
        "",
        "Test your knowledge in teams. Prizes for the best three teams!",
        "",
        "*🗺️ THE PLAN*",
        "→ Teams of four",
        "→ Six rounds",
        "",
        "*🎒 BRING ALONG*",
        "• Good mood 😄",
        "• Water 💧",
        "",
        "*⚠️ MEETING POINT*",
        "• Main entrance",
        "",
        "🌧️ Weather-dependent! Check Telegram and Instagram for updates before you leave.",
        "",
        "We can’t wait to see you there! ✨",
        "",
        "With lots of love,",
        "Team ESN MESA",
        "#MESAlovesYOU 🥨🩷💜",
      ].join("\n")
    );
    expect(r.plain).not.toContain("*");
    expect(r.html).toContain("<b>PUB QUIZ</b>");
    expect(r.markdown).toContain("**PUB QUIZ**");
    expect(r.bold).toHaveLength(4);
  });

  it("links web addresses in the preview/ESN HTML and pretix Markdown; Chat and Telegram keep them as typed (round 2026-11-08)", () => {
    const r = renderDescription(
      filled({ intro: "Route on https://www.komoot.com/tour/12_34?x=1&y=2. Photos (https://de.wikipedia.org/wiki/Tegernsee_(See)) too!" })
    );
    expect(r.html).toContain(
      'Route on <a href="https://www.komoot.com/tour/12_34?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">https://www.komoot.com/tour/12_34?x=1&amp;y=2</a>. Photos ('
    );
    expect(r.html).toContain('<a href="https://de.wikipedia.org/wiki/Tegernsee_(See)" target="_blank" rel="noopener noreferrer">https://de.wikipedia.org/wiki/Tegernsee_(See)</a>) too!');
    expect(r.markdown).toContain("Route on <https://www.komoot.com/tour/12_34?x=1&y=2>. Photos (<https://de.wikipedia.org/wiki/Tegernsee_(See)>) too!");
    expect(r.chat).toContain("Route on https://www.komoot.com/tour/12_34?x=1&y=2. Photos");
    expect(r.telegram).toContain("Route on https://www.komoot.com/tour/12_34?x=1&amp;y=2. Photos");
    expect(r.telegram).not.toContain("<a ");
    // Bold lines keep their link; only http(s) addresses with a host are linked.
    expect(renderLines([{ text: "Sign up: https://pretix.eu/esnmesa/x/", bold: true }]).html).toBe(
      '<b>Sign up: <a href="https://pretix.eu/esnmesa/x/" target="_blank" rel="noopener noreferrer">https://pretix.eu/esnmesa/x/</a></b>'
    );
    expect(renderLines([{ text: "javascript:alert(1) https:// http://x <b>", bold: false }]).html).toBe("javascript:alert(1) https:// http://x &lt;b&gt;");
    expect(splitUrls("see https://a.de/x.")).toEqual([
      { text: "see ", url: false },
      { text: "https://a.de/x", url: true },
      { text: ".", url: false },
    ]);
  });

  it("leaves the title line out when there is no title", () => {
    expect(renderDescription(filled({ title: "" })).plain.split("\n")[0]).toBe("🗓️ Monday, 29 September 2025");
  });

  it("shows placeholders for missing parts, so the preview always works", () => {
    const r = renderDescription(emptyFields());
    expect(r.plain).toContain("[DAY], [DATE] [MONTH] [YEAR]");
    expect(r.plain).toContain("⏰ [TIME]");
    expect(r.plain).toContain("[EXCITING HOOK]");
    expect(r.plain).not.toContain("IMPORTANT INFORMATION");
  });

  it("renders TBA time and price", () => {
    const r = renderDescription(filled({ time: "tba", price: "TBA" }));
    expect(r.chat).toContain("⏰ TBA");
    expect(r.chat).toContain("💸 TBA (ESNcard holders € 7.50)");
    const v = validateAll(filled({ time: "tba", price: "TBA" }), "2025-01-01");
    expect(v.ok).toBe(true);
    expect(v.warnings).toEqual(expect.arrayContaining(['The time is still "TBA" – update it once it is fixed.']));
  });

  it("escapes HTML in the preview", () => {
    expect(renderDescription(filled({ venue: "<script>alert(1)</script>" })).html).toContain("&lt;script&gt;");
  });
});

describe("the 4,096-character limit", () => {
  it("counts the Chat message as posted, bold markers included", () => {
    const d = filled();
    expect(descriptionLength(d)).toBe(renderDescription(d).chat.length);
    expect(renderDescription(d).chat.length).toBe(renderDescription(d).plain.length + 2 * 3);
  });

  it("is an error just above the limit, not at it", () => {
    const base = filled({ intro: "" });
    const room = CONFIG.MAX_CHARS - descriptionLength({ ...base, intro: "x" }) + 1;
    expect(descriptionLength({ ...base, intro: "x".repeat(room) })).toBe(CONFIG.MAX_CHARS);
    expect(lengthError({ ...base, intro: "x".repeat(room) })).toBeNull();
    const err = lengthError({ ...base, intro: "x".repeat(room + 10) });
    expect(err).toBe("The description is 4,106 characters long – the maximum is 4,096. Please shorten it by 10 characters.");
    expect(validateStep({ ...base, intro: "x".repeat(room + 10) }, "intro").errors).toContain(err);
  });
});

describe("validation", () => {
  it("a complete description is valid", () => {
    expect(validateAll(filled(), "2025-01-01")).toMatchObject({ ok: true, firstInvalid: null });
  });

  it("names the missing parts per step", () => {
    const v = validateAll(emptyFields());
    expect(v.ok).toBe(false);
    expect(v.firstInvalid).toBe("basics");
    expect(v.errors.basics).toEqual(expect.arrayContaining(["The event name is missing.", "Pick the event date.", "The venue is missing."]));
    expect(v.errors.intro).toContain("Describe the event in 2–4 sentences.");
    expect(v.errors.program).toHaveLength(2);
    // What ESN Activities needs has its own step below the preview (round 2026-10-30).
    expect(v.errors.esn).toEqual(expect.arrayContaining(["Pick the ESN activity type (needed for ESN Activities).", "Describe the goal of the event (needed for ESN Activities)."]));
    expect(v.errors.extras).not.toContain("Pick the ESN activity type (needed for ESN Activities).");
  });

  it("refuses the example programme until it is replaced (usability review #2)", () => {
    const v = validateAll(filled({ program: "Welcome and introductions\nThe main part\nDrinks afterwards" }), "2025-01-01");
    expect(v.ok).toBe(false);
    expect(v.errors.program[0]).toMatch(/still has the example text \("Welcome and introductions"\)/);
    expect(validateAll(filled({ program: "- the main part." }), "2025-01-01").ok).toBe(false);
    expect(validateAll(filled({ program: "The main part of the hike is the ridge\nDrinks afterwards at the hut" }), "2025-01-01").ok).toBe(true);
  });

  it("the goal must say something; ratings are optional (the type's defaults)", () => {
    expect(validateAll(filled({ esnGoal: "Fun." })).errors.esn).toContain("The goal is very short – say in a sentence what the event wants to achieve.");
    expect(validateAll(filled({ esnAccess: "" })).errors.esn).toEqual([]);
  });

  it("warns without blocking", () => {
    const v = validateAll(filled({ intro: "Only one sentence.", bring: "Water", dateIso: "2020-01-01" }), "2025-01-01");
    expect(v.ok).toBe(true);
    expect(v.warnings.join(" ")).toMatch(/1 sentence\(s\).*past|past.*1 sentence/s);
    expect(v.warnings.some((w) => w.includes("emoji"))).toBe(true);
  });

  it("ESN objectives follow the type unless changed by hand", () => {
    const d = applyEsnDefaults({ ...filled(), esnType: "9", esnObjectives: "413,426" }, "10");
    expect(d.esnObjectives).toBe("424,425,428");
    const kept = applyEsnDefaults({ ...filled(), esnType: "9", esnObjectives: "413" }, "10");
    expect(kept.esnObjectives).toBe("413");
  });

  it("coerces stored data and templates keep the date", () => {
    expect(coerceFields({ title: 3, weather: "true", extra: "x" })).toEqual({ ...emptyFields(), weather: true });
    expect(fromTemplate(filled({ dateIso: "2024-01-01", title: "Old quiz" }), filled({ dateIso: "2026-11-05", title: "" }))).toMatchObject({
      dateIso: "2026-11-05",
      title: "Old quiz",
    });
  });

  it("a gap of a reusable text has to be filled in (2026-12-27)", () => {
    const d = filled({ program: "Train at [fill in: train time]\nWalk [the long way]", closing: "see [fill in: who]" });
    expect(validateStep(d, "program").errors).toEqual(["Fill in what is new this time: train time."]);
    expect(validateStep(d, "extras").errors).toEqual(["Fill in what is new this time: who."]);
    expect(validateAll(d).ok).toBe(false);
    expect(validateStep(filled({ program: "Walk [the long way]" }), "program").errors).toEqual([]);
  });

  it("an earlier event gives its words, not its time, place and price (2026-12-27)", () => {
    const old = filled({ time: "08:10", venue: "Old bar", meeting: "Hauptbahnhof", meetingTime: "07:50", price: "9", esncardPrice: "7", hook: "the old hook" });
    const now = filled({ time: "19:00", venue: "New bar", meeting: "", meetingTime: "", price: "TBA", esncardPrice: "", hook: "" });
    expect(fromTemplate(old, now)).toMatchObject({ time: "19:00", venue: "New bar", meeting: "", meetingTime: "", price: "TBA", esncardPrice: "", hook: "the old hook" });
    expect(fromTemplate(old, { ...now, venue: "" })).toMatchObject({ venue: "Old bar", meeting: "Hauptbahnhof", meetingTime: "", time: "19:00" });
  });
});

describe("template search (Search.gs)", () => {
  const pool = [
    searchEntry("1", "Hiking Tegernsee", { title: "Hiking Tegernsee", dateIso: "2025-05-01", venue: "Tegernsee" }),
    searchEntry("2", "Hiking Tegernsee", { title: "Hiking Tegernsee 2", dateIso: "2025-09-01" }),
    searchEntry("3", "Pubquiz", { title: "Pubquiz", dateIso: "2025-06-01", venue: "Shamrock" }),
    searchEntry("4", "Wanderung Zugspitze", { title: "Wanderung Zugspitze", dateIso: "2025-07-01" }),
    searchEntry("5", "Stammtisch", { title: "Stammtisch", dateIso: "2025-08-01", intro: "We go hiking afterwards" }),
    searchEntry("6", "München bei Nacht", { title: "München bei Nacht", dateIso: "2025-04-01" }),
  ];

  it("folds umlauts and stems words", () => {
    expect(searchFold("München")).toBe("muenchen");
    expect(searchFold("München", true)).toBe("munchen");
    expect(searchStem("hiking")).toBe("hik");
    expect(searchStem("wanderung")).toBe("wander");
    expect(searchWords("pub quiz")).toContain("pubquiz");
  });

  it("finds by word start, synonyms, joined words; name matches first", () => {
    const r = searchTemplates(pool, "hike");
    expect(r.rows.map((x) => x.rec.eventId)).toEqual(["2", "4", "5"]);
    expect(r.rows[0].earlier.map((x) => x.eventId)).toEqual(["1"]);
    expect(searchAlternatives("hike")).toContain("wander");
    expect(searchTemplates(pool, "pub quiz").rows.map((x) => x.rec.eventId)).toEqual(["3"]);
    expect(searchTemplates(pool, "munchen").rows.map((x) => x.rec.eventId)).toEqual(["6"]);
    expect(searchTemplates(pool, "muenchen").rows.map((x) => x.rec.eventId)).toEqual(["6"]);
  });

  it("without a query shows the most recent, grouped, and can expand a group", () => {
    const r = searchTemplates(pool, "", "3");
    expect(r.rows).toHaveLength(4);
    expect(r.rows.some((x) => x.rec.eventId === "3")).toBe(false);
    const expanded = searchTemplates(pool, "tegernsee", undefined, "hiking tegernsee");
    expect(expanded.rows.map((x) => x.rec.eventId)).toEqual(["2", "1"]);
  });
});

describe("changes since the review (usability review #17)", () => {
  it("names the steps whose fields changed", () => {
    const before = filled();
    expect(changedSteps(before, { ...before })).toEqual([]);
    expect(changedSteps(before, { ...before, price: "12", program: "Something else" })).toEqual(["program", "pricing"]);
    expect(changedSteps(before, { ...before, esnGoal: `${before.esnGoal} More.` })).toEqual(["esn"]);
  });
});

describe("the meeting point (round 2026-11-02)", () => {
  const hike = (over: Partial<DescriptionFields> = {}) =>
    filled({ title: "Hike at the Tegernsee", time: "9:00", venue: "Tegernsee", meeting: "München Hauptbahnhof (Bayerstraße 10a, 80335 München)", meetingTime: "8.15", ...over });

  it("comes first, then the start with the venue – only when there is one (layout B)", () => {
    const lines = renderDescription(hike()).plain.split("\n");
    expect(lines.slice(0, 6)).toEqual([
      "HIKE AT THE TEGERNSEE",
      "",
      "🗓️ Monday, 29 September 2025",
      "🤝 08:15 · München Hauptbahnhof (Bayerstraße 10a, 80335 München)",
      "📍 09:00 · Tegernsee",
      "💸 € 9.50 (ESNcard holders € 7.50)",
    ]);
    expect(renderDescription(hike({ meetingTime: "" })).plain).toContain("🤝 Meeting point: München Hauptbahnhof (Bayerstraße 10a, 80335 München)\n📍 09:00 · Tegernsee\n");
    expect(renderDescription(hike({ meetingTime: "tba" })).plain).toContain("🤝 Meeting point: München Hauptbahnhof (Bayerstraße 10a, 80335 München)\n");
    // Without a meeting point: time and venue on their own lines.
    expect(renderDescription(filled()).plain).not.toContain("🤝");
    expect(renderDescription(filled()).plain.split("\n").slice(2, 6)).toEqual(["🗓️ Monday, 29 September 2025", "⏰ 19:30", "📍 LMU Main Building", "💸 € 9.50 (ESNcard holders € 7.50)"]);
  });

  it("checks the meeting time; a meeting time after the start is only a warning", () => {
    expect(validateStep(hike(), "basics")).toEqual({ errors: [], warnings: [] });
    expect(validateStep(hike({ meeting: "" }), "basics").errors).toEqual(["Add the meeting point for the meeting time – or clear the time."]);
    expect(validateStep(hike({ meetingTime: "early" }), "basics").errors).toEqual(['"early" is not a meeting time – one time on the 24-hour clock, e.g. 08:15.']);
    expect(validateStep(hike({ meetingTime: "8–9" }), "basics").errors).toHaveLength(1);
    expect(validateStep(hike({ meetingTime: "9:30" }), "basics").warnings).toEqual(["The meeting time (09:30) is after the start (09:00)."]);
    expect(validateStep(hike({ meetingTime: "" }), "basics")).toEqual({ errors: [], warnings: [] });
  });

  it("older drafts without the fields still load; the fields belong to the basics step", () => {
    expect(coerceFields({ venue: "Shamrock" })).toMatchObject({ meeting: "", meetingTime: "" });
    expect(changedSteps(hike(), hike({ meeting: "Ostbahnhof" }))).toEqual(["basics"]);
  });
});

describe("an event's words as the next text of its series", () => {
  const old = filled({ intro: "Join us. It is lovely.", program: "Train at [fill in: train time], platform [fill in: platform]\nWalk (2 km)", bring: "Water", priceNote: "" });

  it("a filled-in gap is no change, and becomes a gap again", () => {
    const event = { ...old, program: "Train at 08:12, platform 5\n\nWalk (2 km)", price: "99", title: "Other" };
    expect(seriesTextChanges(old, event)).toEqual([]);
    expect(nextSeriesText(old, event).program.split("\n")[0]).toBe("Train at [fill in: train time], platform [fill in: platform]");
  });

  it("other words are, with the gaps kept in the lines that stayed", () => {
    const event = { ...old, program: "Train at 08:12, platform 5\nSwim", intro: "Join us at the lake." };
    expect(seriesTextChanges(old, event)).toEqual([
      { key: "intro", label: "Intro", before: "Join us. It is lovely.", after: "Join us at the lake." },
      { key: "program", label: "What will happen?", before: old.program, after: "Train at [fill in: train time], platform [fill in: platform]\nSwim" },
    ]);
    expect(nextSeriesText(null, event)).toBe(event);
  });
});

describe("links with a name (2026-12-27)", () => {
  const links = "Route | https://www.komoot.com/tour/1?a=1&b=2\nReserve gear [skis] | https://shop.example.de/x_(1)";

  it("are the last thing before the goodbye, named where the channel can", () => {
    const r = renderDescription(filled({ links, important: "Main entrance" }));
    expect(r.chat).toContain("• Main entrance\n\n*🔗 LINKS*\n• <https://www.komoot.com/tour/1?a=1&b=2|Route>\n• <https://shop.example.de/x_(1)|Reserve gear [skis]>\n\nWe can’t wait to");
    expect(r.html).toContain('• <a href="https://www.komoot.com/tour/1?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Route</a>');
    expect(r.telegram).toContain('• <a href="https://www.komoot.com/tour/1?a=1&amp;b=2">Route</a>');
    expect(r.markdown).toContain("• [Reserve gear \\[skis\\]](<https://shop.example.de/x_(1)>)");
    expect(renderDescription(filled()).plain).not.toContain("LINKS");
  });

  it("copied for a channel: names, not long addresses", () => {
    const d = filled({ links });
    expect(textFor("pretix", d).text).toContain("[Route](<https://www.komoot.com");
    expect(textFor("telegram", d).html).toContain('">Route</a>');
    expect(textFor("telegram", d).text).toContain("• Route: https://www.komoot.com");
    expect(plainLinks(renderDescription(d).chat)).toContain("• Route: https://www.komoot.com/tour/1?a=1&b=2\n");
  });

  it("only web addresses become links; a link without a name takes the site's", () => {
    expect(descriptionLinks('A | javascript:alert(1)\nB | https://x.de/"onclick\nC | https://localhost\n | https://www.dav.de/huts?x=1\nhttps://alpen.de')).toEqual([
      { label: "dav.de", url: "https://www.dav.de/huts?x=1" },
      { label: "alpen.de", url: "https://alpen.de" },
    ]);
  });

  it("a missing or wrong address blocks, an open gap is named, a missing name only warns", () => {
    const check = (l: string) => validateStep(filled({ links: l }), "program");
    expect(check(links).errors).toEqual([]);
    expect(check("Route | ").errors[0]).toContain('"Route" has no address');
    expect(check("Route | see the chat").errors[0]).toContain("not a web address");
    expect(check("Tickets | [fill in: ticket link]").errors).toEqual(["Fill in what is new this time: ticket link."]);
    expect(check(" | https://alpen.de")).toMatchObject({ errors: [], warnings: [expect.stringContaining("Give every link a name")] });
    expect(check(Array(6).fill("A | https://alpen.de").join("\n")).errors).toContain("At most 5 links.");
  });

  it("the form keeps half-written rows, and a series' text its gap", () => {
    for (const rows of [[{ label: "Route", url: "" }], [{ label: "", url: "kom" }], [{ label: "Buy a ", url: "https://a.de" }]]) expect(joinLinks(splitLinks(joinLinks(rows)))).toBe(joinLinks(rows));
    const old = filled({ links: "Tickets | [fill in: ticket link]" });
    expect(seriesTextChanges(old, filled({ links: "Tickets | https://museum.de/7" }))).toEqual([]);
    expect(seriesTextChanges(old, filled({ links: `${old.links}\nMap | https://a.de` })).map((c) => c.key)).toEqual(["links"]);
  });
});
