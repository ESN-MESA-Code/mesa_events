// Every event gets its series, or a place of its own, when it is made (2026-12-29): the event's page asks nobody.
import { afterAll, describe, expect, it } from "vitest";
import { USERS, admin, as, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as B from "@/lib/actions/bigEvents";
import * as F from "@/lib/actions/formats";
import { settleSeries } from "@/lib/actions/series";

const events: string[] = [];
const tag = crypto.randomUUID().slice(0, 6);
const name = (s: string) => `${s} ${tag}x`;
const placeOf = async (id: string) => (await admin.from("events").select("format_id, event_formats(name), event_workspaces!event_workspaces_event_id_fkey(series_id, drive_series(category, name))").eq("id", id).single()).data!;
const lies = async (id: string) => {
  const w = [(await placeOf(id)).event_workspaces].flat()[0] as { drive_series: { category: string; name: string } | null } | undefined;
  return w?.drive_series ? `${w.drive_series.category}/${w.drive_series.name}` : null;
};
const make = async (title: string, more: Parameters<typeof createEvent>[0] = {}) => {
  const e = await createEvent({ title, starts_at: hoursFromNow(24 * 30), ...more });
  events.push(e.id);
  return e.id;
};
const db = async () => ({ supabase: await as(USERS.events) });

afterAll(async () => {
  await admin.from("jobs").delete().in("event_id", events);
  await admin.from("events").delete().in("id", events);
  await admin.from("event_formats").delete().like("name", `%${tag}x%`);
  await admin.from("drive_series").delete().like("name", `%${tag}x%`);
});

describe("settling the series", () => {
  it("a new event starts its own; the next of that name joins it, also written another way; settled stays settled", async () => {
    const a = await make(name("Quiz"));
    await settleSeries(await db(), a);
    const b = await make(`ESN MESA ${name("quiz")} – WiSe 26/27`);
    await settleSeries(await db(), b);
    expect([await lies(a), await lies(b)]).toEqual([`Local Events/${name("Quiz")}`, `Local Events/${name("Quiz")}`]);
    expect((await placeOf(a)).event_formats).toEqual({ name: name("Quiz") });
    expect((await placeOf(b)).format_id).toBe((await placeOf(a)).format_id);
    await settleSeries(await db(), a, { drive_category: "Hikes", apart: true });
    expect([await lies(a), (await placeOf(a)).event_formats]).toEqual([`Local Events/${name("Quiz")}`, { name: name("Quiz") }]);
  });

  it("the weekend in a town is not the hike or the day trip there", async () => {
    const [day, hike, again] = [await make(`Day trip to ${name("Burg")}`, { type: "day_trip" }), await make(`Hike to ${name("Burg")}`, { type: "day_trip" }), await make(name("Burg"), { type: "day_trip" })];
    for (const id of [day, hike, again]) await settleSeries(await db(), id);
    expect([await lies(day), await lies(hike), await lies(again)]).toEqual([`Day Trips/${name("Burg")}`, `Hikes/Hike to ${name("Burg")}`, `Day Trips/${name("Burg")}`]);
  });

  it("imported events of the name without a series join it, others do not", async () => {
    const [old, other] = [await make(`ESN MESA ${name("Choir")}`, { starts_at: hoursFromNow(-24 * 200) }), await make(name("Chess"), { starts_at: hoursFromNow(-24 * 200) })];
    await admin.from("events").update({ source: "import", status: "completed" }).in("id", [old, other]);
    const id = await make(name("Choir"));
    await settleSeries(await db(), id);
    expect((await placeOf(old)).event_formats).toEqual({ name: name("Choir") });
    expect((await placeOf(other)).format_id).toBeNull();
    // Nothing is made in Drive for them.
    expect(await lies(old)).toBeNull();
  });

  it("a merged series' name leads to the one that took it over", async () => {
    const [a, b] = [await make(name("Leutasch")), await make(name("Leutaschklamm"))];
    for (const id of [a, b]) await settleSeries(await db(), id);
    const into = (await placeOf(b)).format_id!;
    expect((await F.mergeFormats(await actionContext(USERS.events), { from: (await placeOf(a)).format_id!, into })).ok).toBe(true);
    const c = await make(name("Leutasch"));
    await settleSeries(await db(), c);
    expect([(await placeOf(a)).format_id, (await placeOf(c)).format_id]).toEqual([into, into]);
    expect(await lies(c)).toBe(`Local Events/${name("Leutaschklamm")}`);
  });

  it("a series whose place is another one's gets a number", async () => {
    const { data: place } = await admin.from("drive_series").insert({ category: "Local Events", name: name("Tandem") }).select("id").single();
    await admin.from("event_formats").insert({ name: name("Tandem old"), drive_series_id: place!.id });
    const { data: f } = await admin.from("event_formats").insert({ name: name("Tandem") }).select("id").single();
    const id = await make(name("Tandem"));
    await admin.from("events").update({ format_id: f!.id }).eq("id", id);
    await settleSeries(await db(), id);
    expect(await lies(id)).toBe(`Local Events/${name("Tandem")} (2)`);
    expect((await placeOf(id)).format_id).toBe(f!.id);
  });

  it("HR's own events too, and run again they are a series", async () => {
    const hr = await actionContext(USERS.hr);
    const base = { title: name("Retreat"), type: "special", starts_at: "2097-03-10T18:00", location: "", ocs_needed: 1, helpers_needed: 1 };
    const made = await B.createInternalEvent(hr, base);
    if (!made.ok) throw new Error(made.message);
    events.push(made.data.id);
    expect(await lies(made.data.id)).toBe(`Internal Events/${name("Retreat")}`);
    const again = await B.repeatEvent(hr, { event_id: made.data.id, starts_at: "2098-03-10T18:00" });
    if (!again.ok) throw new Error(again.message);
    events.push(again.data.id);
    expect(await lies(again.data.id)).toBe(await lies(made.data.id));
    expect((await placeOf(again.data.id)).event_formats).toEqual({ name: name("Retreat") });
  });

  it("moved: to one of its own, with a number; back again, and the empty one goes along", async () => {
    const events = await actionContext(USERS.events);
    const [a, b] = [await make(name("Salsa")), await make(name("Salsa"))];
    for (const id of [a, b]) await settleSeries(await db(), id);
    expect((await F.moveEvent(events, { event_id: b, format_id: null })).ok).toBe(true);
    expect([await lies(b), (await placeOf(b)).event_formats]).toEqual([`Local Events/${name("Salsa")} (2)`, { name: `${name("Salsa")} (2)` }]);
    const own = (await placeOf(b)).format_id!;
    // Its only event: it stays on its own.
    expect((await F.moveEvent(events, { event_id: b, format_id: null })).ok).toBe(true);
    expect((await placeOf(b)).format_id).toBe(own);
    const into = (await placeOf(a)).format_id!;
    expect((await F.moveEvent(events, { event_id: b, format_id: into })).ok).toBe(true);
    expect([await lies(b), (await placeOf(b)).format_id]).toEqual([`Local Events/${name("Salsa")}`, into]);
    expect((await admin.from("event_formats").select("active, merged_into").eq("id", own).single()).data).toEqual({ active: false, merged_into: into });
    expect(await F.moveEvent(await actionContext(USERS.comms), { event_id: b, format_id: null })).toMatchObject({ ok: false, error: "forbidden" });
  });

  it("a series that was there before, or has a text, is not merged away with its last event", async () => {
    const { data: f } = await admin.from("event_formats").insert({ name: name("Tango"), created_at: "2026-01-01T00:00:00Z" }).select("id").single();
    const [a, b] = [await make(name("Tango")), await make(name("Milonga"))];
    for (const id of [a, b]) await settleSeries(await db(), id);
    expect((await F.moveEvent(await actionContext(USERS.events), { event_id: a, format_id: (await placeOf(b)).format_id })).ok).toBe(true);
    expect((await placeOf(a)).format_id).toBe((await placeOf(b)).format_id);
    expect((await admin.from("event_formats").select("active").eq("id", f!.id).single()).data!.active).toBe(true);
  });

  it("only the planners: not the event's OC, nor a member", async () => {
    const id = await make(name("Yoga"), { oc: USERS.oc });
    for (const who of [USERS.oc, USERS.member]) {
      const { error } = await (await as(who)).rpc("settle_event_series", { event: id, new_category: "Hikes", new_name: "x" });
      expect(error?.code).toBe("42501");
    }
    expect(await lies(id)).toBeNull();
  });
});
