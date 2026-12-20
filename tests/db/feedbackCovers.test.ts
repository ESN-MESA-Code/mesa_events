// Participant feedback UI (M2) and public event covers – migration
// 20261213002000:
// * event-covers is a public bucket for images up to 5 MB; only the Events
//   and Comms teams upload, replace and remove in an event's folder – since
//   20261219001600 not the event's OC; helpers, other members and anon never;
// * set_event_cover() checks the file and returns the replaced one; the
//   column cannot be changed around it; the setEventCover action removes
//   the old file;
// * site_events.cover_image_url is the public object path – for public
//   events only;
// * sugar_event_pending() / sugar_participant_waiting(): the event's
//   participant thank-yous waiting for an OK, for its OC and Board/HR only.
// Needs the `appreciation` flag on (the local demo has it on; not changed here).
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SUPABASE_URL, TEST_TAG, USERS, admin, anonClient, as, createEvent, daysFromNow, type Db, type SeedUser } from "../helpers/local";
import { actionContext } from "./actionContext";
import { setEventCover } from "@/lib/actions/covers";
import { coverPath } from "@/lib/covers";

type Json = Record<string, unknown>;
const uid = () => crypto.randomUUID();
const png = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64"));
const BUCKET = "event-covers";

let pub: { id: string }; // public on the website (approved description), OC oc@, helper helper@
let hidden: { id: string }; // not on the website (no approved description), OC oc@
let other: { id: string }; // OC volunteer1@
const files: string[] = [];

async function upload(c: Db, eventId: string, type = "image/png") {
  const path = coverPath(eventId, "image/png");
  const r = await c.storage.from(BUCKET).upload(path, png, { contentType: type });
  if (!r.error) files.push(path);
  return { path, error: r.error };
}

async function call<T = unknown>(c: Db, fn: string, args: Json = {}) {
  const { data, error } = await c.rpc(fn as never, args as never);
  return { data: data as T, error };
}

beforeAll(async () => {
  const { data: flag } = await admin.rpc("feature_enabled", { feature: "appreciation" });
  if (flag !== true) throw new Error("These tests need the appreciation flag on (local demo)");
  pub = await createEvent({ title: "Covers Public Event", status: "confirmed", starts_at: daysFromNow(-1), oc: USERS.oc, helpers: [USERS.helper] });
  hidden = await createEvent({ title: "Covers Hidden Event", status: "confirmed", starts_at: daysFromNow(3), oc: USERS.oc });
  other = await createEvent({ title: "Covers Other Event", status: "confirmed", starts_at: daysFromNow(4), oc: USERS.volunteer1 });
  const { error } = await admin.from("descriptions").upsert({ event_id: pub.id, status: "approved", approved_text: "A public test event.", approved_at: new Date().toISOString(), fields: {} });
  if (error) throw new Error(error.message);
});

afterAll(async () => {
  const ids = [pub, hidden, other].filter(Boolean).map((e) => e.id);
  await admin.from("sugar_notes").delete().in("event_id", ids);
  if (files.length) await admin.storage.from(BUCKET).remove(files);
  const { data: left } = await admin.storage.from(BUCKET).list(pub?.id ?? "none");
  if (left?.length) await admin.storage.from(BUCKET).remove(left.map((f) => `${pub.id}/${f.name}`));
  await admin.from("events").delete().eq("created_by", TEST_TAG).like("title", "Covers %");
});

describe("the event-covers bucket", () => {
  it("is public, images only, up to 5 MB", async () => {
    const { data } = await admin.storage.getBucket(BUCKET);
    expect(data).toMatchObject({ public: true, file_size_limit: 5 * 1024 * 1024 });
    expect([...(data!.allowed_mime_types ?? [])].sort()).toEqual(["image/avif", "image/jpeg", "image/png", "image/webp"]);
  });

  it.each([
    ["the Events team", USERS.events],
    ["the Comms team", USERS.comms],
  ] as [string, SeedUser][])("%s may upload into the event's folder", async (_, user) => {
    expect((await upload(await as(user), pub.id)).error).toBeNull();
  });

  it.each([
    // The cover follows the ESN visual identity: not the OC's job (round 2026-12-19).
    ["the event's OC", USERS.oc],
    ["a helper of the event", USERS.helper],
    ["another member", USERS.member],
    ["Finance", USERS.finance],
    ["the OC of another event", USERS.volunteer1],
  ] as [string, SeedUser][])("%s may not upload", async (_, user) => {
    expect((await upload(await as(user), pub.id)).error).not.toBeNull();
  });

  it("anon may not upload, but anyone may load a cover by its public URL", async () => {
    expect((await upload(anonClient(), pub.id)).error).not.toBeNull();
    const { path } = await upload(await as(USERS.events), pub.id);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/image\/png/);
  });

  it("refuses folders that are no event and other file types", async () => {
    const events = await as(USERS.events);
    expect((await events.storage.from(BUCKET).upload(`not-an-event/${uid()}.png`, png, { contentType: "image/png" })).error).not.toBeNull();
    expect((await upload(events, pub.id, "image/svg+xml")).error).not.toBeNull();
    expect((await upload(events, pub.id, "text/html")).error).not.toBeNull();
  });

  it("only Events and Comms remove covers", async () => {
    const { path } = await upload(await as(USERS.events), pub.id);
    for (const u of [USERS.oc, USERS.helper, USERS.member]) {
      await (await as(u)).storage.from(BUCKET).remove([path]);
      expect((await admin.storage.from(BUCKET).list(pub.id, { search: path.split("/")[1] })).data, u.email).toHaveLength(1);
    }
    await (await as(USERS.comms)).storage.from(BUCKET).remove([path]);
    expect((await admin.storage.from(BUCKET).list(pub.id, { search: path.split("/")[1] })).data).toHaveLength(0);
  });
});

describe("set_event_cover() and site_events", () => {
  it("sets an uploaded cover, refuses missing files, others and direct updates", async () => {
    const comms = await as(USERS.comms);
    const first = await upload(comms, pub.id);
    expect((await call(comms, "set_event_cover", { event: pub.id, path: `${pub.id}/${uid()}.png` })).error?.code).toBe("22023");
    expect((await call(comms, "set_event_cover", { event: pub.id, path: first.path.replace(pub.id, other.id) })).error?.code).toBe("22023");
    for (const u of [USERS.oc, USERS.helper, USERS.member, USERS.finance]) expect((await call(await as(u), "set_event_cover", { event: pub.id, path: first.path })).error?.code, u.email).toBe("42501");
    expect((await call(anonClient(), "set_event_cover", { event: pub.id, path: first.path })).error).not.toBeNull();

    expect(await call(comms, "set_event_cover", { event: pub.id, path: first.path })).toMatchObject({ data: null, error: null });
    // Around the function: refused (the trigger), whatever RLS allows.
    const direct = await (await as(USERS.events)).from("events").update({ cover_image_path: null }).eq("id", pub.id);
    expect(direct.error?.code).toBe("42501");
    expect((await admin.from("events").select("cover_image_path").eq("id", pub.id).single()).data!.cover_image_path).toBe(first.path);

    const second = await upload(await as(USERS.events), pub.id);
    expect((await call(await as(USERS.events), "set_event_cover", { event: pub.id, path: second.path })).data).toBe(first.path);
  });

  it("site_events shows the public object path for public events only", async () => {
    const { data: row } = await admin.from("events").select("cover_image_path").eq("id", pub.id).single();
    const path = row!.cover_image_path!;
    for (const c of [anonClient(), await as(USERS.member)]) {
      const { data } = await c.from("site_events").select("id, cover_image_url").eq("id", pub.id).single();
      expect(data!.cover_image_url).toBe(`/storage/v1/object/public/${BUCKET}/${path}`);
    }
    // A cover on an event that is not on the website stays off it.
    const h = await upload(await as(USERS.events), hidden.id);
    expect((await call(await as(USERS.events), "set_event_cover", { event: hidden.id, path: h.path })).error).toBeNull();
    expect((await anonClient().from("site_events").select("id").eq("id", hidden.id)).data).toEqual([]);
    expect(JSON.stringify((await anonClient().from("site_events").select("cover_image_url")).data)).not.toContain(h.path);
    // Hidden by the Events team: gone, cover included.
    await admin.from("events").update({ public_hidden: true }).eq("id", pub.id);
    expect((await anonClient().from("site_events").select("id").eq("id", pub.id)).data).toEqual([]);
    await admin.from("events").update({ public_hidden: false }).eq("id", pub.id);
  });

  it("the setEventCover action replaces the cover and removes the old file; an empty path removes the cover", async () => {
    const ctx = await actionContext(USERS.comms);
    const { data: before } = await admin.from("events").select("cover_image_path").eq("id", pub.id).single();
    const old = before!.cover_image_path!;
    const fresh = await upload(ctx.supabase, pub.id);
    expect(await setEventCover(ctx, { event_id: pub.id, path: fresh.path })).toMatchObject({ ok: true });
    const name = (p: string) => p.split("/")[1]!;
    expect((await admin.storage.from(BUCKET).list(pub.id, { search: name(old) })).data).toHaveLength(0);
    expect((await admin.storage.from(BUCKET).list(pub.id, { search: name(fresh.path) })).data).toHaveLength(1);
    expect(await setEventCover(await actionContext(USERS.helper), { event_id: pub.id, path: "" })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await setEventCover(ctx, { event_id: pub.id, path: "../../etc/passwd" })).toMatchObject({ ok: false, error: "invalid_input" });
    expect(await setEventCover(ctx, { event_id: pub.id, path: "" })).toMatchObject({ ok: true });
    expect((await admin.from("events").select("cover_image_path").eq("id", pub.id).single()).data!.cover_image_path).toBeNull();
    expect((await anonClient().from("site_events").select("cover_image_url").eq("id", pub.id).single()).data!.cover_image_url).toBeNull();
  });
});

describe("participant thank-yous waiting for an OK", () => {
  let note: string;

  beforeAll(async () => {
    const key = uid();
    await admin.from("participants").insert({ event_id: pub.id, first_name: "Coverina", last_name: "Testerton", notice_version: "2026-12-13", terms_version: "2026-10-23", attendee_key: key });
    const r = await call<Json>(admin, "feedback_submit", { event: pub.id, attendee: key, ip_hash: `test-${uid()}`, rating: 5, thanks: "Thank you, team!", sign_as: "Coverina" });
    if (r.error) throw new Error(r.error.message);
    expect(r.data).toMatchObject({ notes: 1 });
  });

  it("the event's OC and Board/HR see them; helpers and other members don't", async () => {
    const [n] = (await call<Json[]>(await as(USERS.oc), "sugar_event_pending", { event: pub.id })).data;
    expect(n).toMatchObject({ source: "participant", status: "pending", body: "Thank you, team!", author_label: "Coverina", batch_size: 1, recipients: ["Olga"], can_approve: true });
    note = n!.id as string;
    for (const u of [USERS.board, USERS.hr]) expect((await call<Json[]>(await as(u), "sugar_event_pending", { event: pub.id })).data, u.email).toHaveLength(1);
    for (const u of [USERS.helper, USERS.member, USERS.events, USERS.executive, USERS.volunteer1]) expect((await call<Json[]>(await as(u), "sugar_event_pending", { event: pub.id })).data, u.email).toEqual([]);
    expect((await call(anonClient(), "sugar_event_pending", { event: pub.id })).error).not.toBeNull();
    // Nothing of the participant's check-in in the response.
    expect(JSON.stringify((await call(await as(USERS.oc), "sugar_event_pending", { event: pub.id })).data)).not.toMatch(/Testerton|author_participant_id/);
  });

  it("counts per event for Home, and none once approved", async () => {
    const ids = [pub.id, hidden.id, other.id];
    expect((await call(await as(USERS.oc), "sugar_participant_waiting", { event_ids: ids })).data).toEqual([{ event_id: pub.id, event_title: "Covers Public Event", waiting: 1 }]);
    expect((await call(await as(USERS.volunteer1), "sugar_participant_waiting", { event_ids: ids })).data).toEqual([]);
    expect((await call(await as(USERS.member), "sugar_participant_waiting", { event_ids: ids })).data).toEqual([]);
    expect((await call(await as(USERS.oc), "sugar_approve", { note })).error).toBeNull();
    expect((await call(await as(USERS.oc), "sugar_participant_waiting", { event_ids: ids })).data).toEqual([]);
    expect((await call(await as(USERS.oc), "sugar_event_pending", { event: pub.id })).data).toEqual([]);
  });
});
