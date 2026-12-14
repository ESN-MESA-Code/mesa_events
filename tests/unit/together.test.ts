import { describe, expect, it } from "vitest";
import { buildQuilt, cameLabel, dateRangeLabel, moreLabel, monthLabelOf, nameChips, thumbnailLine, thumbnailWeeks, MAX_STITCHES } from "@/lib/together/quilt";
import { buildSky, eventDust, eventTree, insetSky, layoutStars, starConnections, countriesUpTo } from "@/lib/together/sky";
import { buildPlaylist, countrySlide, DEFAULT_SHOW, loopLabel, loopSeconds, parseShowSettings, pickNotes, showQuery, NOTES_MAX_LENGTH } from "@/lib/together/show";
import { signShowLink, verifyShowLink, showLinkSecret, SHOW_LINK_HOURS } from "@/lib/together/showLink";
import { isUnreachable, participantNotesMessage, sugarDigestMessage, thankNudgeMessage, wrappedReadyMessage } from "@/lib/together/notifications";
import { parseDrawing } from "@/lib/together/drawing";
import { hashString, seededRandom } from "@/lib/together/random";
import { notesLine, storyPages, wrappedKicker, wrappedTitle } from "@/lib/together/wrapped";
import type { Contributor, QuiltEvent, ShowData, ShowNote, TogetherData, WrappedData } from "@/lib/together/load";

const oc = (id: string, name: string | null = id): Contributor => ({ role: "oc", id, name, star_id: name ? id : null, star_name: name });
const helper = (id: string, name: string | null = id): Contributor => ({ role: "helper", id, name, star_id: name ? id : null, star_name: name });

function event(id: string, week: number, startsAt: string, extra: Partial<QuiltEvent> = {}): QuiltEvent {
  return { id, title: `Event ${id}`, slug: id, starts_at: startsAt, week, family: "trip", category: "Trips", checkins: 10, countries: 3, contributors: [oc("a"), helper("b")], top_note: null, ...extra };
}

const SEMESTER: TogetherData["semester"] = { id: "2026-2", label: "Winter 2026/27", starts_on: "2026-10-01", ends_on: "2027-03-31", weeks: 27, current_week: 11 };

describe("the Quilt", () => {
  it("puts every event in its week, in date order, with one column per week", () => {
    const q = buildQuilt({ semester: SEMESTER, events: [event("late", 5, "2026-10-30T18:00:00Z"), event("early", 5, "2026-10-27T18:00:00Z"), event("one", 1, "2026-10-01T18:00:00Z")] });
    expect(q.weeks).toHaveLength(27);
    expect(q.weeks[0]!.patches.map((p) => p.id)).toEqual(["one"]);
    expect(q.weeks[4]!.patches.map((p) => p.id)).toEqual(["early", "late"]);
    expect(q.latest?.id).toBe("late");
    expect(q.weeks.filter((w) => w.patches.length).map((w) => w.week)).toEqual([1, 5]);
  });

  it("marks future weeks and the current one", () => {
    const q = buildQuilt({ semester: SEMESTER, events: [] });
    expect(q.weeks[10]).toMatchObject({ current: true, future: false });
    expect(q.weeks[11]).toMatchObject({ current: false, future: true });
    expect(q.weeks[9]!.future).toBe(false);
  });

  it("weeks start on Mondays and carry month labels where a month begins", () => {
    const q = buildQuilt({ semester: SEMESTER, events: [] });
    for (const w of q.weeks) expect(new Date(`${w.start}T12:00:00Z`).getUTCDay()).toBe(1);
    expect(q.weeks[0]!.monthLabel).toBe("Oct");
    expect(q.weeks.filter((w) => w.monthLabel).map((w) => w.monthLabel)).toEqual(["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr"]); // the last week holds 1 April
    expect(monthLabelOf("2026-10-26")).toBe("Nov"); // holds Sunday 1 November
    expect(monthLabelOf("2026-11-02")).toBeNull();
  });

  it("clamps weeks into the semester and caps the stitches", () => {
    const q = buildQuilt({ semester: SEMESTER, events: [event("x", 40, "2027-03-30T18:00:00Z", { checkins: 400 })] });
    expect(q.patches[0]).toMatchObject({ week: 27, stitches: MAX_STITCHES });
  });

  it("names: dots for everyone, chips only for named people, '+1 more helper' for the rest", () => {
    const q = buildQuilt(
      { semester: SEMESTER, events: [event("s", 9, "2026-11-29T08:00:00Z", { title: "Salzburg Trip", contributors: [oc("a", "Ana"), oc("c", "Chloé"), oc("d", "Diego"), helper("h1", "Hugo"), helper("h2", null), helper("h3", "Ida"), helper("h4", "Jo"), helper("h5", "Kai")] })] },
      [{ id: "s", ends_at: "2026-11-30T18:00:00Z", returning: 4, country_codes: ["IT", "ES"] }]
    );
    const p = q.patches[0]!;
    expect(p.oc).toHaveLength(3);
    expect(p.helpers).toHaveLength(5);
    expect(p.accessibleName).toBe("Salzburg Trip, 29–30 Nov, 3 organisers, 5 helpers");
    expect(nameChips(p.helpers)).toEqual({ names: ["Hugo", "Ida", "Jo", "Kai"], more: 1 });
    expect(moreLabel(1, "helper")).toBe("+1 more helper");
    expect(moreLabel(2, "oc")).toBe("+2 more organisers");
    expect(p.countryCodes).toEqual(["IT", "ES"]);
    // No per-person counts or ranks on a patch.
    expect(Object.keys(p).filter((k) => /rank|score|per_?person/i.test(k))).toEqual([]);
  });

  it("date labels", () => {
    expect(dateRangeLabel("2026-11-29T08:00:00Z", null)).toBe("29 Nov");
    expect(dateRangeLabel("2026-11-29T08:00:00Z", "2026-11-29T20:00:00Z")).toBe("29 Nov");
    expect(dateRangeLabel("2026-11-29T08:00:00Z", "2026-11-30T20:00:00Z")).toBe("29–30 Nov");
    expect(dateRangeLabel("2026-11-30T08:00:00Z", "2026-12-01T20:00:00Z")).toBe("30 Nov – 1 Dec");
    // Berlin dates: 23:30 UTC on 31 Oct is already 1 Nov in Berlin.
    expect(dateRangeLabel("2026-10-31T23:30:00Z", null)).toBe("1 Nov");
    expect(cameLabel(86, 23)).toBe("86 came · from 23 countries");
    expect(cameLabel(0, 0)).toBe("No check-ins recorded");
  });

  it("thumbnail: the last 10 weeks, two squares a week and '+n'", () => {
    const events = [1, 2, 3].map((i) => event(`w3-${i}`, 3, `2026-10-1${i}T18:00:00Z`)).concat([event("w11", 11, "2026-12-10T18:00:00Z")]);
    const q = buildQuilt({ semester: SEMESTER, events });
    const weeks = thumbnailWeeks(q, 11);
    expect(weeks.map((w) => w.week)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(weeks[1]).toMatchObject({ squares: [{ id: "w3-1" }, { id: "w3-2" }], more: 1 });
    expect(thumbnailLine(17, 48)).toBe("17 events so far, made by 48 helpers and OCs");
    expect(thumbnailLine(0, 0)).toMatch(/No events yet/);
  });
});

describe("the Constellation", () => {
  it("draws the stars inside the inset box, keeping the canvas and the events' people", () => {
    const people = (ids: string[]) => ids.map((id) => ({ role: "helper" as const, star_id: id, star_name: id }));
    const sky = buildSky([
      { id: "e1", title: "A", week: 1, family: "party", checkins: 3, contributors: people(["a", "b", "c"]) },
      { id: "e2", title: "B", week: 2, family: "trip", checkins: 0, contributors: people(["c", "d"]) },
    ], 1600, 720);
    const inset = insetSky(sky, 200, 90);
    expect([inset.width, inset.height]).toEqual([1600, 720]);
    for (const s of inset.stars) {
      expect(s.x).toBeGreaterThanOrEqual(200);
      expect(s.x).toBeLessThanOrEqual(1400);
      expect(s.y).toBeGreaterThanOrEqual(90);
      expect(s.y).toBeLessThanOrEqual(630);
    }
    expect(inset.events.map((e) => e.stars)).toEqual(sky.events.map((e) => e.stars));
    expect(inset.stars.map((s) => s.id)).toEqual(sky.stars.map((s) => s.id));
  });

  const p = (role: "oc" | "helper", id: string | null) => ({ role, star_id: id, star_name: id });

  it("spans each event with a tree around the first OC (no hairball)", () => {
    expect(eventTree([p("oc", "A"), p("helper", "B"), p("helper", "C")])).toEqual([["A", "B"], ["A", "C"]]);
    // Several OCs: joined to the hub; helpers round-robin over the OCs.
    expect(eventTree([p("oc", "A"), p("oc", "B"), p("helper", "C"), p("helper", "D"), p("helper", "E")])).toEqual([["A", "B"], ["A", "C"], ["B", "D"], ["A", "E"]]);
    // No OC: the first helper is the hub. Unnamed (hidden) people have no star.
    expect(eventTree([p("helper", "X"), p("helper", null), p("helper", "Y")])).toEqual([["X", "Y"]]);
    expect(eventTree([p("oc", "A"), p("oc", "A")])).toEqual([]);
    // n stars → n−1 lines.
    const many = [p("oc", "O"), ...Array.from({ length: 30 }, (_, i) => p("helper", `h${i}`))];
    expect(eventTree(many)).toHaveLength(30);
  });

  it("lays the stars out the same way every time (seeded), inside the sky", () => {
    const ids = Array.from({ length: 25 }, (_, i) => `s${i}`);
    const edges: [string, string][] = ids.slice(1).map((id, i) => [ids[i]!, id]);
    const a = layoutStars(ids, edges);
    const b = layoutStars([...ids].reverse(), [...edges]);
    for (const id of ids) {
      expect(b.get(id)!.x).toBeCloseTo(a.get(id)!.x, 6);
      expect(b.get(id)!.y).toBeCloseTo(a.get(id)!.y, 6);
      expect(a.get(id)!.x).toBeGreaterThanOrEqual(0);
      expect(a.get(id)!.x).toBeLessThanOrEqual(1344);
    }
  });

  it("builds stars, lines per event and connections; dust is seeded", () => {
    const sky = buildSky([
      { id: "e1", title: "Trip", week: 2, family: "trip", checkins: 30, returning: 10, countryCodes: ["IT"], contributors: [p("oc", "A"), p("helper", "B")] },
      { id: "e2", title: "Party", week: 5, family: "party", checkins: 50, countryCodes: ["ES", "IT"], contributors: [p("oc", "B"), p("helper", "C"), p("helper", null)] },
    ]);
    expect(sky.stars.map((s) => s.id).sort()).toEqual(["A", "B", "C"]);
    const b = starConnections(sky, "B");
    expect([...b.peers].sort()).toEqual(["A", "C"]);
    expect(b.welcomed).toBe(80);
    expect(starConnections(sky, "B", 3).events.map((e) => e.id)).toEqual(["e1"]);
    expect(countriesUpTo(sky, 2)).toEqual(["IT"]);
    expect(countriesUpTo(sky, 5)).toEqual(["ES", "IT"]);
    const e1 = sky.events[0]!;
    expect(eventDust(e1)).toEqual(eventDust(e1));
    expect(eventDust(e1)).toHaveLength(30);
    // About a third bright (10 of 30 returning); none for an event without returning people.
    const bright = eventDust(e1).filter((d) => d.bright).length;
    expect(bright).toBeGreaterThan(0);
    expect(bright).toBeLessThan(30);
    expect(eventDust({ ...e1, returning: 0 }).filter((d) => d.bright)).toEqual([]);
    expect(eventDust({ ...e1, checkins: 500 })).toHaveLength(120);
  });

  it("seeded random is deterministic", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    const r1 = seededRandom("x");
    const r2 = seededRandom("x");
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });
});

function note(id: string, body = `Thanks ${id}`): ShowNote {
  return { id, body, drawing_svg: null, drawing_alt: null, author_label: "Ana", recipient_label: "Ben", source: "member", event_title: null, created_at: "2026-12-01T10:00:00Z", hearts: 0, reactions: 0 } as ShowNote;
}

function showData(extra: Partial<ShowData> = {}): ShowData {
  return {
    audience: "public",
    time_window: "four_weeks",
    generated_at: "2026-12-14T10:00:00Z",
    semester: { ...SEMESTER, current_week: 11 },
    totals: { events: 3, volunteers: 5, checkins: 80, attendees_approx: 70, countries: 4, notes: 9 },
    country_totals: [{ code: "IT", total: 20 }, { code: "ES", total: 10 }, { code: "other", total: 4, countries: 2 }],
    quilt: [{ event_id: "e1", title: "Trip", starts_at: "2026-12-01T10:00:00Z", week: 10, family: "trip", category: null, checkins: 30, contributors: [] }],
    notes: Array.from({ length: 14 }, (_, i) => note(`n${i}`)),
    spotlight: [1, 2, 3].map((i) => ({ event_id: `s${i}`, title: `S${i}`, starts_at: "2026-12-01T10:00:00Z", family: "trip" as const, category: null, contributors: [], thank_you: null })),
    upcoming: [],
    ...extra,
  } as ShowData;
}

describe("show mode", () => {
  it("parses settings strictly, with defaults", () => {
    expect(parseShowSettings({})).toEqual(DEFAULT_SHOW);
    expect(parseShowSettings({ audience: "members", slides: "quilt,title,bogus,quilt", speed: "1.5", window: "semester" })).toEqual({ audience: "members", slides: ["quilt", "title"], speed: 1.5, window: "semester" });
    expect(parseShowSettings({ speed: "7" }).speed).toBe(1);
    const s = parseShowSettings({ audience: "members", slides: "title,closing", speed: "2", window: "two_weeks" });
    expect(parseShowSettings(new URLSearchParams(showQuery(s)))).toEqual(s);
  });

  it("loop length follows the speed", () => {
    expect(loopSeconds({ slides: ["title"], speed: 1 })).toBe(5);
    expect(loopSeconds({ slides: ["title"], speed: 2 })).toBe(10);
    expect(loopLabel(210)).toBe("about 3½ min");
  });

  it("picks 4–6 notes from the top 12, none over 280 characters, previous loop's last", () => {
    const notes = [note("long", "x".repeat(NOTES_MAX_LENGTH + 1)), ...Array.from({ length: 14 }, (_, i) => note(`n${i}`))];
    for (let loop = 0; loop < 20; loop++) {
      const picked = pickNotes(notes, loop);
      expect(picked.length).toBeGreaterThanOrEqual(4);
      expect(picked.length).toBeLessThanOrEqual(6);
      expect(new Set(picked.map((n) => n.id)).size).toBe(picked.length);
      for (const n of picked) {
        expect(n.id).not.toBe("long");
        expect(Number(n.id.slice(1))).toBeLessThan(12);
      }
    }
    expect(pickNotes(notes, 3)).toEqual(pickNotes(notes, 3));
    const first = pickNotes(notes, 0).map((n) => n.id);
    const second = pickNotes(notes, 1, first).map((n) => n.id);
    // 12 in the pool, at most 6 shown: the next loop shows none of the previous ones.
    expect(second.filter((id) => first.includes(id))).toEqual([]);
    expect(pickNotes(notes.slice(0, 3), 0)).toHaveLength(2);
  });

  it("builds the playlist in the chosen order and leaves empty slides out", () => {
    const s = { ...DEFAULT_SHOW, slides: ["closing", "numbers", "spotlight", "notes", "quilt"] as const, speed: 1 };
    const list = buildPlaylist({ ...s, slides: [...s.slides] }, showData(), 0);
    const kinds = list.map((x) => x.kind);
    expect(kinds.slice(0, 5)).toEqual(["closing", "numbers", "countries", "spotlight", "spotlight"]);
    expect(kinds.filter((k) => k === "note").length).toBeGreaterThanOrEqual(4);
    expect(kinds.at(-1)).toBe("quilt");
    const bare = buildPlaylist({ ...DEFAULT_SHOW, slides: ["notes", "quilt", "spotlight"] }, showData({ notes: [], quilt: [], spotlight: [] }));
    expect(bare.map((x) => x.kind)).toEqual(["title"]);
    expect(buildPlaylist({ ...DEFAULT_SHOW, slides: ["title"], speed: 0.5 }, showData())[0]!.seconds).toBe(2.5);
  });

  it("countries slide groups the small ones", () => {
    expect(countrySlide(showData().country_totals)).toEqual({ shown: [{ code: "IT", total: 20 }, { code: "ES", total: 10 }], more: 2, total: 4 });
    const many = Array.from({ length: 15 }, (_, i) => ({ code: `C${i}`, total: 20 - i }));
    expect(countrySlide(many)).toMatchObject({ more: 3, total: 15 });
  });
});

describe("signed public show links", () => {
  const secret = "s".repeat(40);
  const settings = { ...DEFAULT_SHOW, slides: ["title", "notes"] as ("title" | "notes")[] };
  const now = Date.UTC(2026, 11, 14, 10);
  const params = (url: string) => new URLSearchParams(url);

  it("verifies its own links and returns the signed settings", () => {
    const { url, expiresAt } = signShowLink(settings, now, secret);
    expect(expiresAt).toBe(now + SHOW_LINK_HOURS * 3_600_000);
    const check = verifyShowLink(params(url), now + 60_000, secret);
    expect(check).toEqual({ ok: true, settings, expiresAt });
  });

  it("expires after 24 hours", () => {
    const { url } = signShowLink(settings, now, secret);
    expect(verifyShowLink(params(url), now + 24 * 3_600_000 + 1000, secret)).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects tampering, other secrets, extras and missing signatures", () => {
    const { url } = signShowLink(settings, now, secret);
    const p = params(url);
    p.set("slides", "title,notes,quilt");
    expect(verifyShowLink(p, now, secret)).toEqual({ ok: false, reason: "invalid" });
    const later = params(url);
    later.set("exp", String(Number(later.get("exp")) + 3600 * 24 * 30));
    expect(verifyShowLink(later, now, secret).ok).toBe(false);
    expect(verifyShowLink(params(url), now, "t".repeat(40))).toEqual({ ok: false, reason: "invalid" });
    expect(verifyShowLink(params(`${url}&audience=members`), now, secret).ok).toBe(false);
    const noSig = params(url);
    noSig.delete("sig");
    expect(verifyShowLink(noSig, now, secret)).toEqual({ ok: false, reason: "missing" });
  });

  it("needs a real secret in production", () => {
    expect(showLinkSecret({ SHOW_LINK_SECRET: secret })).toBe(secret);
    expect(showLinkSecret({ SUPABASE_SERVICE_ROLE_KEY: "service" })).not.toBe("service");
    expect(() => showLinkSecret({ NODE_ENV: "production" })).toThrow();
  });
});

describe("notifications", () => {
  it("texts without private content", () => {
    expect(thankNudgeMessage("Salzburg Trip", "https://x/sugar/new?event=1")).toMatch(/Want to thank someone from \*?Salzburg Trip\*?\?/);
    expect(sugarDigestMessage({ public: 0, private: 0 }, "u")).toBeNull();
    const digest = sugarDigestMessage({ public: 2, private: 1 }, "https://x/sugar");
    expect(digest).toMatch(/3/);
    expect(digest).toContain("https://x/sugar");
    expect(wrappedReadyMessage("Winter 2026/27", "https://x/wrapped")).toMatch(/Your Semester Wrapped is here\./);
    expect(participantNotesMessage(0, "Trip", "u")).toBeNull();
    expect(participantNotesMessage(2, "Trip", "u")).toMatch(/2/);
    expect(isUnreachable(new Error("Chat DM failed (403)"))).toBe(true);
    expect(isUnreachable(new Error("Google Chat is not configured"))).toBe(true);
    expect(isUnreachable(new Error("boom"))).toBe(false);
  });
});

describe("drawings and Wrapped", () => {
  it("only canonical sugar drawings are replayed stroke by stroke", () => {
    expect(parseDrawing(null)).toBeNull();
    expect(parseDrawing('<svg><script>alert(1)</script></svg>')).toBeNull();
  });

  it("Wrapped texts", () => {
    expect(wrappedKicker("Winter 2026/27")).toBe("Winter 26/27 · Wrapped");
    expect(wrappedKicker("Summer 2026")).toBe("Summer 26 · Wrapped");
    expect(wrappedTitle("Lena")).toBe("Lena's semester");
    expect(wrappedTitle("James")).toBe("James' semester");
    expect(notesLine(0, 0)).toMatch(/No sugar notes yet/);
    expect(notesLine(5, 2)).toBe("5 sugar notes landed on your board, 2 of them from event participants.");
    const w = { available: true, events_count: 3, people_worked_with: 1, first_time_oc: { event_id: "e", title: "Trip", starts_at: "" }, notes_received: 1, notes_from_participants: 0 } as Extract<WrappedData, { available: true }>;
    expect(storyPages(w).map((p) => p.key)).toEqual(["events", "people", "oc", "notes"]);
    expect(storyPages({ ...w, first_time_oc: null }).map((p) => p.key)).toEqual(["events", "people", "notes"]);
  });
});
