// Publishing, slimmed down (round 2026-12-19): the pretix link is a field on
// the event, set by Comms; the status per event covers the Chat space,
// pretix and ESN Activities; Comms keeps a plain advertising to-do list
// (who posts what, where and when, with a tick). The platform posts nothing
// on social media itself.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USERS, admin, as, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as P from "@/lib/actions/publishing";
import * as T from "@/lib/actions/commsTodos";
import { runDueJobs, type JobDeps } from "@/lib/jobs/runner";
import { HANDLERS } from "@/lib/jobs/handlers";
import { googleClients } from "@/lib/google";
import { berlinDate } from "@/lib/dates";

const deps: JobDeps = { admin, google: googleClients(admin, { GOOGLE_MODE: "fake" }), env: {}, baseUrl: "http://mesa.test" };
async function runJobs() {
  for (let i = 0; i < 10; i++) {
    const r = await runDueJobs(deps, HANDLERS, { worker: "publishing-test" });
    if (!r.claimed) break;
  }
}
const space = `spaces/FAKEPUB${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
let approved: string;
let other: string;
const created: string[] = [];
const todos: string[] = [];
const due = (h: number) => `${berlinDate(hoursFromNow(h))}T10:00`;

beforeAll(async () => {
  for (const title of ["Pub approved", "Pub other"]) {
    const e = await createEvent({ title, starts_at: hoursFromNow(24 * 6), oc: USERS.oc, helpers: [USERS.helper] });
    created.push(e.id);
    await admin.from("descriptions").upsert({ event_id: e.id, status: "approved" });
  }
  [approved, other] = created as [string, string];
  await admin.from("events").update({ chat_space_name: space }).eq("id", approved);
});
afterAll(async () => {
  await admin.from("comms_todos").delete().in("id", todos);
  await admin.from("fake_chat_messages").delete().eq("space", space);
  await admin.from("jobs").delete().in("event_id", created);
  await admin.from("events").delete().in("id", created);
});

describe("the pretix link (a field on the event since round 2026-12-19)", () => {
  const status = async (u: (typeof USERS)[keyof typeof USERS], ev: string) =>
    Object.fromEntries(((await (await as(u)).rpc("publication_status", { events: [ev] })).data ?? []).map((s) => [s.channel, s]));

  it("only Comms sets it, with a valid pretix event link; one event per page", async () => {
    expect(await P.setPretixReady(await actionContext(USERS.events), { event_id: approved, ready: true, link: "https://pretix.eu/esnmesa/x/" })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.setPretixReady(await actionContext(USERS.comms), { event_id: approved, ready: true, link: "pretix.eu/x" })).toMatchObject({ ok: false, error: "invalid_input" });
    expect(await P.setPretixReady(await actionContext(USERS.comms), { event_id: approved, ready: true })).toMatchObject({ ok: false, message: expect.stringContaining("Paste the link") });
    expect(await P.setPretixReady(await actionContext(USERS.comms), { event_id: approved, ready: true, link: "https://pretix.eu/" })).toMatchObject({ ok: false, message: expect.stringContaining("not the link of a pretix event") });
    const slug = `pub-${approved.slice(0, 8)}`;
    expect((await P.setPretixReady(await actionContext(USERS.comms), { event_id: approved, ready: true, link: `https://pretix.eu/esnmesa/${slug}-old/` })).ok).toBe(true);
    // Setting it again only changes the link and the event's pretix slug.
    expect((await P.setPretixReady(await actionContext(USERS.comms), { event_id: approved, ready: true, link: `https://pretix.eu/esnmesa/${slug}/` })).ok).toBe(true);
    expect((await admin.from("events").select("pretix_url, pretix_slug, pretix_set_by").eq("id", approved).single()).data).toEqual({
      pretix_url: `https://pretix.eu/esnmesa/${slug}/`,
      pretix_slug: slug,
      pretix_set_by: USERS.comms.email,
    });
    expect(await P.setPretixReady(await actionContext(USERS.comms), { event_id: other, ready: true, link: `https://pretix.eu/esnmesa/${slug}/` })).toMatchObject({ ok: false, message: expect.stringContaining("Another event") });
  });

  it("tells the event's Chat space once; the status shows it to staff and the teams, nobody else", async () => {
    await runJobs();
    expect((await admin.from("fake_chat_messages").select("text").eq("space", space).like("text", "%pretix%")).data).toHaveLength(1);
    expect(await status(USERS.oc, approved)).toMatchObject({ pretix: { state: "published" }, chat: { state: expect.any(String) }, esn: { state: "not_planned" } });
    expect(await status(USERS.comms, other)).toMatchObject({ pretix: { state: "not_planned" } });
    expect(await status(USERS.member, approved)).toEqual({});
  });

  it("taken back: the link goes, and the status with it", async () => {
    expect((await P.setPretixReady(await actionContext(USERS.comms), { event_id: approved, ready: false })).ok).toBe(true);
    expect((await admin.from("events").select("pretix_url, pretix_slug").eq("id", approved).single()).data).toEqual({ pretix_url: null, pretix_slug: null });
    expect(await status(USERS.comms, approved)).toMatchObject({ pretix: { state: "not_planned" } });
  });
});

describe("the advertising to-do list (round 2026-12-19)", () => {
  it("Comms adds, changes and deletes; who it is for ticks it off; Events and the Board read; members only their own", async () => {
    const comms = await actionContext(USERS.comms);
    const added = await T.saveCommsTodo(comms, { event_id: approved, what: "Instagram story", assignee: USERS.comms.email, due: due(24) });
    if (!added.ok) throw new Error(added.message);
    todos.push(added.data.id);
    // Not Events, and the assignee must be in Comms.
    expect(await T.saveCommsTodo(await actionContext(USERS.events), { event_id: approved, what: "Post", due: due(24) })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await T.saveCommsTodo(comms, { event_id: approved, what: "Post", assignee: USERS.member.email, due: due(24) })).toMatchObject({ ok: false, message: "Pick someone of the Comms team" });
    expect(await T.saveCommsTodo(comms, { what: "", due: due(24) })).toMatchObject({ ok: false });
    // General ones need no event.
    const general = await T.saveCommsTodo(comms, { what: "This week at ESN MESA", due: due(48) });
    if (!general.ok) throw new Error(general.message);
    todos.push(general.data.id);
    expect((await T.saveCommsTodo(comms, { task_id: general.data.id, what: "This week (story)", due: due(72), note: "Use the calendar picture" })).ok).toBe(true);
    expect((await admin.from("comms_todos").select("what, note, event_id").eq("id", general.data.id).single()).data).toEqual({ what: "This week (story)", note: "Use the calendar picture", event_id: null });

    // Reading.
    const read = async (u: (typeof USERS)[keyof typeof USERS]) => ((await (await as(u)).from("comms_todos").select("id").in("id", todos)).data ?? []).length;
    expect(await read(USERS.comms)).toBe(2);
    expect(await read(USERS.events)).toBe(2);
    expect(await read(USERS.board)).toBe(2);
    expect(await read(USERS.member)).toBe(0);
    expect(await read(USERS.finance)).toBe(0);

    // Ticking off: Comms (here the assignee); not Events.
    expect(await T.checkCommsTodo(await actionContext(USERS.events), { task_id: added.data.id, done: true })).toMatchObject({ ok: false });
    expect((await T.checkCommsTodo(comms, { task_id: added.data.id, done: true })).ok).toBe(true);
    expect((await admin.from("comms_todos").select("done_by").eq("id", added.data.id).single()).data).toEqual({ done_by: USERS.comms.email });
    expect((await T.checkCommsTodo(comms, { task_id: added.data.id, done: false })).ok).toBe(true);
    expect((await admin.from("comms_todos").select("done_at").eq("id", added.data.id).single()).data).toEqual({ done_at: null });

    // Deleting: Comms only.
    expect(await T.deleteCommsTodo(await actionContext(USERS.events), { task_id: general.data.id })).toMatchObject({ ok: false });
    expect((await T.deleteCommsTodo(comms, { task_id: general.data.id })).ok).toBe(true);
    expect((await admin.from("comms_todos").select("id").eq("id", general.data.id)).data).toEqual([]);
  });

  it("goes with its event", async () => {
    const e = await createEvent({ title: "Pub gone", starts_at: hoursFromNow(24 * 8), oc: USERS.oc });
    const r = await T.saveCommsTodo(await actionContext(USERS.comms), { event_id: e.id, what: "Telegram post", due: due(24) });
    if (!r.ok) throw new Error(r.message);
    await admin.from("events").delete().eq("id", e.id);
    expect((await admin.from("comms_todos").select("id").eq("id", r.data.id)).data).toEqual([]);
  });
});
