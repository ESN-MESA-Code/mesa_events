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
  it("happens once: a place of its own, with a number when the name is taken; settled stays settled", async () => {
    const [a, b] = [await make(name("Quiz")), await make(name("Quiz"))];
    await settleSeries(await db(), a);
    await settleSeries(await db(), b);
    expect([await lies(a), await lies(b)]).toEqual([`Local Events/${name("Quiz")}`, `Local Events/${name("Quiz")} (2)`]);
    expect((await placeOf(b)).format_id).toBeNull();
    await settleSeries(await db(), a, { comes_back: true, drive_category: "Hikes" });
    expect([await lies(a), (await placeOf(a)).format_id]).toEqual([`Local Events/${name("Quiz")}`, null]);
  });

  it("comes back: a new series, and the one of before is a run of it too", async () => {
    const [a, b] = [await make(name("Choir")), await make(name("Choir"))];
    await settleSeries(await db(), a);
    await settleSeries(await db(), b, { comes_back: true });
    expect(await lies(b)).toBe(await lies(a));
    expect((await placeOf(b)).event_formats).toEqual({ name: name("Choir") });
    expect((await placeOf(a)).format_id).toBe((await placeOf(b)).format_id);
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

  it("taken out of its series, an event ahead gets a place of its own", async () => {
    const id = await make(name("Salsa"));
    await settleSeries(await db(), id, { comes_back: true });
    expect((await F.unlinkEvents(await actionContext(USERS.events), { event_ids: [id] })).ok).toBe(true);
    expect([await lies(id), (await placeOf(id)).format_id]).toEqual([`Local Events/${name("Salsa")} (2)`, null]);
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
