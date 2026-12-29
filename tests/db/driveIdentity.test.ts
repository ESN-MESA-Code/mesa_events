// Event folders keep their identity (2026-12-27, lib/jobs/driveFolders.ts):
// by id and stamp, never by name; one writer; renamed and moved, not made
// again; stopped with a reason when something is off; and nothing private in
// the Docs every member can open. Fake Drive only.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { semesterFolderName } from "@/lib/photos";
import { USERS, admin, as, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as P from "@/lib/actions/playbook";
import { HANDLERS } from "@/lib/jobs/handlers";
import { googleClients } from "@/lib/google";
import { MemoryDriveClient } from "@/lib/google/fakes";
import { DriveAccessError, DriveBusyError, type DriveStamp } from "@/lib/google/types";
import { folderClaim } from "@/lib/jobs/driveFolders";
import type { JobDeps } from "@/lib/jobs/runner";
import { loadSeriesChoice } from "@/lib/playbook";

const created: string[] = [];
const seriesIds: string[] = [];
/** The series the events of a test belong to, unless they say otherwise. */
let series: { id: string; name: string };
const newSeries = async (category = "Local Events", more: object = {}) => {
  const { data, error } = await admin.from("drive_series").insert({ category, name: `Series x${crypto.randomUUID().slice(0, 8)}`, ...more }).select("id, name").single();
  expect(error).toBeNull();
  seriesIds.push(data!.id);
  return data!;
};
/** The series (event_formats) whose place that is. */
const seriesAt = async (place: string) => {
  const known = (await admin.from("event_formats").select("id").eq("drive_series_id", place).maybeSingle()).data;
  if (known) return known.id;
  const { data, error } = await admin.from("event_formats").insert({ name: `At ${place}`, drive_series_id: place }).select("id").single();
  expect(error).toBeNull();
  return data!.id;
};
const roots: string[] = [];
let ws: MemoryDriveClient;
let photos: MemoryDriveClient;
let deps: JobDeps;

const event = async (over: Parameters<typeof createEvent>[0] = {}, of: string | null = series.id) => {
  const e = await createEvent({ title: `Identity ${crypto.randomUUID().slice(0, 6)}`, starts_at: "2097-02-10T18:00:00Z", oc: USERS.oc, helpers: [USERS.helper], ...over });
  created.push(e.id);
  if (of) expect((await admin.from("event_workspaces").upsert({ event_id: e.id, series_id: of }, { onConflict: "event_id" })).error).toBeNull();
  return e;
};
const run = (kind: string, id: string, more: object = {}, d = deps) => HANDLERS[kind]!({ payload: { event_id: id, ...more } } as never, d) as Promise<Record<string, unknown>>;
const sync = (id: string, d = deps) => run("drive.workspace_sync", id, {}, d);
/** "Create it now" for an event that has started. */
const ask = async (id: string) => expect((await (await as(USERS.events)).rpc("request_workspace_sync", { event: id })).error).toBeNull();
const wsRow = async (id: string) => (await admin.from("event_workspaces").select("*").eq("event_id", id).maybeSingle()).data;
const photoRow = async (id: string) => (await admin.from("event_photo_folders").select("*").eq("event_id", id).maybeSingle()).data;
const change = async (id: string, patch: Record<string, unknown>) => expect((await admin.from("events").update(patch as never).eq("id", id)).error).toBeNull();
const pathOf = (d: MemoryDriveClient, id: string): string => {
  const f = d.folders.get(id)!;
  return f.parent === d.root ? f.name : `${pathOf(d, f.parent)}/${f.name}`;
};
/** The event folders (not areas, semesters and series). */
const eventFolders = (d: MemoryDriveClient) => [...d.folders].filter(([, f]) => /^(\d{4} (SoSe|WiSe) - )?\d{4}-\d{2}-\d{2} /.test(f.name));
/** The app's two exports per event; the team's plan is not one. */
const exportsIn = () => [...ws.docs.values()].filter((d) => d.stamp?.kind !== "plan");
const info = async (id: string) => ws.docs.get((await wsRow(id))!.info_doc_id!)!.html;

beforeEach(async () => {
  const tag = crypto.randomUUID().slice(0, 8);
  ws = new MemoryDriveClient(`id-ws-${tag}`);
  photos = new MemoryDriveClient(`id-photos-${tag}`);
  roots.push(ws.root, photos.root);
  deps = { admin, google: { ...googleClients(admin, { GOOGLE_MODE: "fake" }), drive: photos, workspaces: ws }, env: {}, baseUrl: "http://mesa.test" };
  series = await newSeries();
});
afterAll(async () => {
  // In batches, and heard of: the ids of all events in one address are too long for the server (2026-12-27), and what
  // is left disturbs the files that run after this one.
  const gone = async (ids: string[], remove: (some: string[]) => PromiseLike<{ error: { message: string } | null }>) => {
    for (let i = 0; i < ids.length; i += 50) expect((await remove(ids.slice(i, i + 50))).error).toBeNull();
  };
  await gone(roots, (some) => admin.from("drive_containers").delete().in("root_id", some));
  expect((await admin.from("drive_claims").delete().like("claim_key", "event:%")).error).toBeNull();
  await gone(created, (some) => admin.from("jobs").delete().in("event_id", some));
  await gone(created, (some) => admin.from("events").delete().in("id", some));
  await gone(seriesIds, (some) => admin.from("event_formats").delete().in("drive_series_id", some));
  await gone(seriesIds, (some) => admin.from("drive_series").delete().in("id", some));
});

describe("whose folder it is", () => {
  it("two events with the same title and date get a folder each, stamped", async () => {
    const a = await event({ title: "Twin quiz" });
    const b = await event({ title: "Twin quiz" });
    await sync(a.id);
    await sync(b.id);
    const [ra, rb] = [(await wsRow(a.id))!, (await wsRow(b.id))!];
    expect(ra.folder_id).not.toBe(rb.folder_id);
    expect(ra.folder_path).toBe(rb.folder_path);
    expect(ws.folders.get(ra.folder_id!)!.stamp).toEqual({ eventId: a.id, kind: "workspace" });
    expect((await photoRow(a.id))!.folder_id).not.toBe((await photoRow(b.id))!.folder_id);
    expect(ws.docs.get(ra.info_doc_id!)!.stamp).toEqual({ eventId: a.id, kind: "info" });
    expect(ws.shortcuts.get(ra.photos_shortcut_id!)).toMatchObject({ target: (await photoRow(a.id))!.folder_id, stamp: { eventId: a.id, kind: "photos_link" } });
    // One folder id, one event: the database holds it too.
    expect((await admin.from("event_workspaces").update({ folder_id: ra.folder_id }).eq("event_id", b.id)).error?.code).toBe("23505");
  });

  it("a folder of the same name that is not the app's is never taken; IT may, the OC may have a new one", async () => {
    const e = await event({ title: "Namesake" });
    await sync((await event({ title: "First of the series" })).id);
    const home = [...ws.folders].find(([, f]) => f.name === series.name)![0];
    const stranger = await ws.ensureChild(home, "2096 WiSe - 2097-02-10 Namesake");
    ws.addFile(stranger.id, "private.pdf");
    expect(await sync(e.id)).toEqual({ stopped: "namesake" });
    expect(await wsRow(e.id)).toMatchObject({ folder_id: null, drive_problem: "namesake", candidate_id: stranger.id });
    expect(ws.folders.get(stranger.id)!.stamp).toBeUndefined();

    expect(await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: e.id, kind: "workspace", choice: "use" })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.resolveEventFolder(await actionContext(USERS.member), { event_id: e.id, kind: "workspace", choice: "new" })).toMatchObject({ ok: false, error: "forbidden" });
    expect((await (await as(USERS.oc)).rpc("resolve_event_folder", { event: e.id, folder_kind: "workspace", choice: "use" })).error?.code).toBe("42501");
    expect((await (await as(USERS.member)).rpc("resolve_event_folder", { event: e.id, folder_kind: "workspace", choice: "new" })).error?.code).toBe("42501");
    expect((await (await as(USERS.events)).rpc("resolve_event_folder", { event: e.id, folder_kind: "workspace", choice: "use" })).error?.code).toBe("42501");
    expect((await P.resolveEventFolder(await actionContext(USERS.admin), { event_id: e.id, kind: "workspace", choice: "use" })).ok).toBe(true);
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: stranger.id, drive_problem: null });
    expect(ws.folders.get(stranger.id)!.stamp).toEqual({ eventId: e.id, kind: "workspace" });

    const other = await event({ title: "Namesake two" });
    // Made by hand, without the app: another name, the same day.
    await ws.ensureChild(home, "2096 WiSe - 2097-02-10 Namesake two, by hand");
    expect(await sync(other.id)).toEqual({ stopped: "namesake" });
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: other.id, kind: "workspace", choice: "new" })).ok).toBe(true);
    await sync(other.id);
    expect(eventFolders(ws).filter(([, f]) => f.name.includes("Namesake two"))).toHaveLength(2);
    expect(await wsRow(other.id)).toMatchObject({ drive_problem: null });
  });

  it("two events that shared a folder before are both held; IT gives it to one, the other gets a new one", async () => {
    const [a, b] = [await event({ title: "Shared before" }), await event({ title: "Shared before" })];
    const old = await ws.ensureFolder(["2096 WiSe", "2097-02-10 Shared before"]);
    const held = { folder_id: null, folder_url: null, candidate_id: old.id, candidate_url: old.url, drive_problem: "conflict" };
    for (const e of [a, b]) expect((await admin.from("event_workspaces").upsert({ event_id: e.id, ...held }, { onConflict: "event_id" })).error).toBeNull();
    // The version before may have bound it again: still held.
    await admin.from("event_workspaces").update({ folder_id: old.id }).eq("event_id", b.id);
    for (const e of [a, b]) expect(await sync(e.id)).toEqual({ stopped: "conflict" });
    expect(ws.folders.get(old.id)!.stamp).toBeUndefined();
    expect(ws.docs.size).toBe(0);
    // Nothing is copied out of it either.
    const c = await event();
    expect(await run("drive.workspace_copy", c.id, { from_event_id: b.id })).toEqual({ skipped: "no source workspace" });
    expect(await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: a.id, kind: "workspace", choice: "use" })).toMatchObject({ ok: false, error: "forbidden" });
    expect((await P.resolveEventFolder(await actionContext(USERS.admin), { event_id: a.id, kind: "workspace", choice: "use" })).ok).toBe(true);
    await sync(a.id);
    expect(await wsRow(a.id)).toMatchObject({ folder_id: old.id, drive_problem: null });
    expect(await sync(b.id)).toEqual({ stopped: "conflict" });
    expect((await P.resolveEventFolder(await actionContext(USERS.admin), { event_id: b.id, kind: "workspace", choice: "use" })).ok).toBe(false);
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: b.id, kind: "workspace", choice: "new" })).ok).toBe(true);
    await sync(b.id);
    expect((await wsRow(b.id))!.folder_id).not.toBe(old.id);
    expect((await wsRow(b.id))!.drive_problem).toBeNull();
  });

  it("a stored folder that carries another event's stamp stops the job, nothing is written", async () => {
    const [a, b] = [await event(), await event()];
    await sync(a.id);
    const id = (await wsRow(a.id))!.folder_id!;
    ws.folders.get(id)!.stamp = { eventId: b.id, kind: "workspace" };
    const docs = JSON.stringify([...ws.docs]);
    expect(await sync(a.id)).toEqual({ stopped: "conflict" });
    expect(JSON.stringify([...ws.docs])).toBe(docs);
  });

  it("a folder from before the stamps keeps its id and gets one; the lost id is found by the stamp", async () => {
    const e = await event({ title: "Legacy" }, null);
    const old = await ws.ensureFolder(["WiSe_96-97", "2097-02-10 Legacy"]);
    await admin.from("event_workspaces").insert({ event_id: e.id, folder_id: old.id, folder_url: old.url, folder_path: "WiSe_96-97/2097-02-10 Legacy" });
    await sync(e.id);
    expect(ws.folders.get(old.id)!.stamp).toEqual({ eventId: e.id, kind: "workspace" });
    // The semester's older name is the same place: not moved.
    expect(pathOf(ws, old.id)).toBe("WiSe_96-97/2097-02-10 Legacy");
    await admin.from("event_workspaces").update({ folder_id: null, folder_url: null }).eq("event_id", e.id);
    await sync(e.id);
    expect((await wsRow(e.id))!.folder_id).toBe(old.id);
  });
});

describe("one writer, no second folder", () => {
  it("two workers at once make one folder and one pair of Docs", async () => {
    const e = await event();
    await Promise.all([sync(e.id), sync(e.id), run("drive.ensure_folder", e.id), run("drive.count_photos", e.id)]);
    expect(eventFolders(ws)).toHaveLength(1);
    expect(eventFolders(photos)).toHaveLength(1);
    expect(exportsIn()).toHaveLength(2);
    expect(ws.docs.size).toBe(3);
    expect(ws.shortcuts.size).toBe(1);
    // Different events at once share one series folder, and one semester for the photos.
    const [a, b] = [await event(), await event()];
    await Promise.all([sync(a.id), sync(b.id)]);
    expect([...ws.folders.values()].filter((f) => f.name === series.name || f.name === "Local Events")).toHaveLength(2);
    expect([...photos.folders.values()].filter((f) => f.name === "2096 WiSe")).toHaveLength(1);
  });

  it("a claim somebody holds makes the job wait and fail, not write; a dead job loses it", async () => {
    const e = await event();
    const key = folderClaim(e.id, "workspace");
    const { data: token } = await admin.rpc("drive_claim", { claim: key, worker: "other" });
    await expect(sync(e.id)).rejects.toThrow(/Another job is working/);
    expect(ws.folders.size).toBe(0);
    await admin.from("drive_claims").update({ expires_at: hoursFromNow(-1) }).eq("claim_key", key);
    await sync(e.id);
    expect((await admin.rpc("drive_renew", { claim: key, held: token! })).data).toBe(false);
    // Members have no business with claims.
    expect((await (await as(USERS.admin)).rpc("drive_claim", { claim: key, worker: "x" })).error).not.toBeNull();
  });

  it("the answer to a create gets lost: the retry finds that folder", async () => {
    const e = await event();
    await sync((await event()).id);
    ws.loseNextAnswer = true;
    await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
    expect((await wsRow(e.id))!.sync_error).toMatch(/answer got lost/);
    await sync(e.id);
    expect(eventFolders(ws)).toHaveLength(2);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: eventFolders(ws)[1]![0], reserved_id: null, sync_error: null });
  });

  it("listings that lag behind (real Drive: up to 20 seconds) make no second folder and no gap in the file list", async () => {
    ws.lagging = photos.lagging = true;
    const [a, b] = [await event(), await event()];
    for (const id of [a.id, a.id, b.id]) await sync(id);
    expect(eventFolders(ws)).toHaveLength(2);
    expect(eventFolders(photos)).toHaveLength(2);
    expect([...ws.folders.values()].filter((f) => f.name === series.name)).toHaveLength(1);
    expect([...photos.folders.values()].filter((f) => f.name === "Public Events")).toHaveLength(1);
    expect(exportsIn()).toHaveLength(4);
    expect(ws.docs.size).toBe(6);
    const names = async () => ((await wsRow(a.id))!.files as Array<{ name: string }>).map((f) => f.name).sort();
    expect(await names()).toEqual(["Event description", "Event info", "Event plan and handover", "Photos"]);
    ws.settleListings();
    await sync(a.id);
    expect(await names()).toEqual(["Event description", "Event info", "Event plan and handover", "Photos"]);
  });

  it("a Doc or shortcut whose answer got lost is found, not made twice – at once, or once Drive lists it", async () => {
    const e = await event();
    await sync(e.id);
    const again = async (kind: "info" | "photos_link", column: "info_doc_id" | "photos_shortcut_id", all: Map<string, { trashed?: boolean; stamp?: { kind: string } }>) => {
      all.get((await wsRow(e.id))![column]!)!.trashed = true;
      const live = () => [...all].filter(([, d]) => !d.trashed && d.stamp?.kind === kind).map(([id]) => id);
      ws.lagging = true;
      ws.loseNextAnswer = true;
      await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
      expect(live()).toHaveLength(1);
      // Not listed yet: waits instead of making another.
      await expect(sync(e.id)).rejects.toThrow(/may have been made just now/);
      ws.settleListings();
      await sync(e.id);
      expect(live()).toEqual([(await wsRow(e.id))![column]]);
      expect((await wsRow(e.id))!.pending_files).toEqual({});
    };
    await again("info", "info_doc_id", ws.docs);
    await again("photos_link", "photos_shortcut_id", ws.shortcuts);
    // Drive never shows it: that proves nothing, however long ago. A person decides.
    const docs = () => [...ws.docs.values()].filter((d) => !d.trashed && d.stamp?.kind === "info").length;
    ws.docs.delete((await wsRow(e.id))!.info_doc_id!);
    await admin.from("event_workspaces").update({ info_doc_id: null, pending_files: { info: hoursFromNow(-48) } }).eq("event_id", e.id);
    expect(await sync(e.id)).toMatchObject({ problems: { info: "unknown" } });
    expect(docs()).toBe(0);
    expect((await wsRow(e.id))!.file_problems).toEqual({ info: "unknown" });
    const file = { event_id: e.id, file: "info" as const };
    expect(await P.remakeEventFile(await actionContext(USERS.member), file)).toMatchObject({ ok: false, error: "forbidden" });
    expect((await (await as(USERS.member)).rpc("resolve_event_file", { event: e.id, file_kind: "info" })).error?.code).toBe("42501");
    expect((await P.remakeEventFile(await actionContext(USERS.oc), file)).ok).toBe(true);
    expect((await P.remakeEventFile(await actionContext(USERS.oc), file)).ok).toBe(false);
    await sync(e.id);
    expect(docs()).toBe(1);
    expect((await wsRow(e.id))!.file_problems).toEqual({});
  });

  it("listed only much later: found then, no second one", async () => {
    const e = await event();
    await sync(e.id);
    ws.docs.get((await wsRow(e.id))!.info_doc_id!)!.trashed = true;
    ws.lagging = true;
    ws.loseNextAnswer = true;
    await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
    // Ten minutes, still not listed.
    await admin.from("event_workspaces").update({ pending_files: { info: hoursFromNow(-1 / 6) } }).eq("event_id", e.id);
    expect(await sync(e.id)).toMatchObject({ problems: { info: "unknown" } });
    ws.settleListings();
    await sync(e.id);
    const row = (await wsRow(e.id))!;
    expect(row).toMatchObject({ file_problems: {}, pending_files: {} });
    expect([...ws.docs].filter(([, d]) => !d.trashed && d.stamp?.kind === "info").map(([id]) => id)).toEqual([row.info_doc_id]);
  });

  it("a stored Doc Drive does not find (404) is not made again by itself; the rest goes on", async () => {
    const e = await event({ title: "Not found" });
    await sync(e.id);
    const row = (await wsRow(e.id))!;
    const lost = ws.docs.get(row.info_doc_id!)!;
    ws.docs.delete(row.info_doc_id!);
    await change(e.id, { title: "Still not found" });
    expect(await sync(e.id)).toMatchObject({ problems: { info: "missing" } });
    expect([...ws.docs.values()].some((d) => d.stamp?.kind === "info")).toBe(false);
    expect(ws.docs.get(row.description_doc_id!)!.html).toContain("Still not found");
    // Visible again: goes on with the same one.
    ws.docs.set(row.info_doc_id!, lost);
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ info_doc_id: row.info_doc_id, file_problems: {} });
    // The whole drive out of reach is an error, not a missing Doc.
    const blind = ws.getNode.bind(ws);
    ws.docs.delete(row.info_doc_id!);
    ws.getNode = async (id) => (id === ws.root ? null : blind(id));
    await expect(sync(e.id)).rejects.toThrow(/cannot be reached/);
  });

  it("Drive says no (busy, refused): nothing was made, so the next try makes it; busy is never \"no access\"", async () => {
    const e = await event();
    const create = ws.createDoc.bind(ws);
    ws.createDoc = async () => {
      throw new DriveBusyError("403 Quota exceeded");
    };
    await expect(sync(e.id)).rejects.toThrow(/Quota/);
    expect((await wsRow(e.id))!.pending_files).toEqual({});
    ws.createDoc = create;
    await sync(e.id);
    expect(exportsIn()).toHaveLength(2);
    const get = ws.getNode.bind(ws);
    ws.getNode = async () => {
      throw new DriveBusyError("403 Quota exceeded");
    };
    await expect(sync(e.id)).rejects.toThrow(/Quota/);
    expect((await wsRow(e.id))!.drive_problem).toBeNull();
    ws.getNode = get;
  });

  it("a new folder instead of the old one gets its own Docs; those in the old one do not count", async () => {
    const e = await event();
    await sync(e.id);
    const old = (await wsRow(e.id))!;
    ws.folders.get(old.folder_id!)!.parent = "elsewhere";
    expect(await sync(e.id)).toEqual({ stopped: "moved_out" });
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: e.id, kind: "workspace", choice: "new" })).ok).toBe(true);
    await sync(e.id);
    const now = (await wsRow(e.id))!;
    expect(now.file_problems).toEqual({});
    expect(ws.docs.get(now.info_doc_id!)!.folder).toBe(now.folder_id);
    expect(now.info_doc_id).not.toBe(old.info_doc_id);
  });

  it("the app's Docs are never locked, and the next update writes over the same ones", async () => {
    const e = await event();
    await sync(e.id);
    const ids = async () => {
      const row = (await wsRow(e.id))!;
      return [row.description_doc_id, row.info_doc_id];
    };
    const first = await ids();
    await change(e.id, { title: "Berlin, renamed" });
    await sync(e.id);
    expect(await ids()).toEqual(first);
    expect(exportsIn()).toHaveLength(2);
    expect(exportsIn().some((d) => d.locked)).toBe(false);
    expect(ws.docs.get(first[1]!)!.html).toContain("Berlin, renamed");
  });

  it("several Docs with the app's stamp, one moved away, one open to others: stops, changes none", async () => {
    const e = await event();
    await sync(e.id);
    const row = (await wsRow(e.id))!;
    const doc = ws.docs.get(row.info_doc_id!)!;
    const problem = async () => (await sync(e.id)).problems;
    doc.folder = "elsewhere";
    expect(await problem()).toEqual({ info: "moved_out" });
    Object.assign(doc, { folder: row.folder_id!, shared: ["anyoneWithLink:reader"], html: "before" });
    expect(await problem()).toEqual({ info: "shared" });
    expect(doc.html).toBe("before");
    doc.shared = [];
    ws.docs.set("twin", { ...doc });
    // The stored id says which one: it goes on, the other is shown for review and never written.
    expect(await problem()).toEqual({ info: "duplicate" });
    expect(doc.html).not.toBe("before");
    expect(ws.docs.get("twin")!.html).toBe("before");
    // Without it nobody knows.
    await admin.from("event_workspaces").update({ info_doc_id: null }).eq("event_id", e.id);
    expect(await problem()).toEqual({ info: "ambiguous" });
    expect(ws.docs.get("twin")!.html).toBe("before");
  });

  it("a stopped workspace is looked at again by itself after an hour", async () => {
    const e = await event();
    const queued = async () => ((await admin.from("jobs").select("id").eq("idempotency_key", `drive.workspace_sync:${e.id}`)).data ?? []).length;
    const stoppedAt = async (updated_at: string) => {
      await admin.from("event_workspaces").delete().eq("event_id", e.id);
      expect((await admin.from("event_workspaces").insert({ event_id: e.id, folder_id: `gone-${e.id}`, drive_problem: "trashed", updated_at })).error).toBeNull();
      await admin.from("jobs").delete().eq("event_id", e.id);
      await admin.rpc("schedule_photo_jobs");
    };
    await stoppedAt(hoursFromNow(-0.5));
    expect(await queued()).toBe(0);
    await stoppedAt(hoursFromNow(-2));
    expect(await queued()).toBe(1);
  });

  it("a job from before a cancellation makes nothing, nor does history", async () => {
    const e = await event();
    await change(e.id, { status: "cancelled" });
    expect(await sync(e.id)).toEqual({ skipped: "event not running" });
    expect(await run("drive.ensure_folder", e.id)).toEqual({ skipped: "event not running" });
    const old = await event();
    await change(old.id, { source: "bot_archive" });
    expect(await sync(old.id)).toEqual({ skipped: "event not running" });
    expect(ws.folders.size + photos.folders.size).toBe(0);
    // Cancelled between the look and the create: the reservation refuses.
    const key = folderClaim(e.id, "workspace");
    const { data: held } = await admin.rpc("drive_claim", { claim: key });
    expect((await admin.rpc("drive_reserve", { event: e.id, folder_kind: "workspace", claim: key, held: held!, new_id: "x" })).data).toBeNull();
    await admin.rpc("drive_release", { claim: key, held: held! });
  });
});

describe("the type in the names of public albums", () => {
  const category = async (name: string) => (await admin.from("event_categories").select("id").eq("name", name).single()).data!.id;
  const album = async (id: string) => pathOf(photos, (await photoRow(id))!.folder_id!).split("/").at(-1);
  const ensure = (id: string) => run("drive.ensure_folder", id);
  const kind = async (f: (id: string) => Promise<void>, more: object = {}) => {
    const { data, error } = await admin.from("event_formats").insert({ name: `Kind ${crypto.randomUUID().slice(0, 8)}x`, ...more }).select("id").single();
    expect(error).toBeNull();
    try {
      await f(data!.id);
    } finally {
      await admin.from("events").update({ format_id: null }).eq("format_id", data!.id);
      await admin.from("event_formats").delete().eq("id", data!.id);
    }
  };
  const waiting = async (id: string) => (await admin.from("jobs").select("id").eq("event_id", id).eq("kind", "drive.ensure_folder").eq("status", "pending")).data!.length;

  it("made with it; none while nothing is known, then it is added; another one replaces it; the workspace has none", async () => {
    const e = await event({ title: "Ballet" });
    await sync(e.id);
    expect(await album(e.id)).toBe("2097-02-10 Ballet");
    await change(e.id, { category_id: await category("Museums & Culture") });
    await sync(e.id);
    expect(await album(e.id)).toBe("2097-02-10 Ballet (Culture)");
    await change(e.id, { category_id: await category("Party & Nightlife"), title: "Ballet night" });
    await sync(e.id);
    expect(await album(e.id)).toBe("2097-02-10 Ballet night (Party)");
    expect((await wsRow(e.id))!.folder_path).toBe(`Local Events/${series.name}/2096 WiSe - 2097-02-10 Ballet night`);
    // Members only: no type, in their area.
    await change(e.id, { audience: "members" });
    await sync(e.id);
    expect(pathOf(photos, (await photoRow(e.id))!.folder_id!)).toBe("Internal Events/2096 WiSe/2097-02-10 Ballet night");
    expect(eventFolders(photos)).toHaveLength(1);
  });

  it("a trip by its place, before the category; the type set on the series before both, its albums follow", async () => {
    const trips = await newSeries("Day Trips");
    await kind(
      async (id) => {
        const e = await event({ title: "Dachau" }, null);
        await change(e.id, { format_id: id, category_id: await category("Museums & Culture") });
        await sync(e.id);
        expect(await album(e.id)).toBe("2097-02-10 Dachau (Day Trip)");
        await admin.from("jobs").delete().eq("event_id", e.id);
        const old = await event({ title: "Long over", starts_at: "2025-02-10T18:00:00Z", status: "completed" }, null);
        await change(old.id, { format_id: id });
        await admin.from("jobs").delete().eq("event_id", old.id);
        const events = await as(USERS.events);
        expect((await events.from("event_formats").update({ album_type: "Nonsense" }).eq("id", id)).error?.code).toBe("23514");
        expect((await events.from("event_formats").update({ album_type: "Culture" }).eq("id", id)).error).toBeNull();
        expect([await waiting(e.id), await waiting(old.id)]).toEqual([1, 0]);
        await ensure(e.id);
        expect(await album(e.id)).toBe("2097-02-10 Dachau (Culture)");
        // Merged into one without: the type goes along.
        await kind(async (into) => {
          expect((await events.rpc("merge_formats", { from_format: id, into_format: into })).error).toBeNull();
          expect((await admin.from("event_formats").select("album_type").eq("id", into).single()).data!.album_type).toBe("Culture");
        });
      },
      { drive_series_id: trips.id }
    );
  });

  it("what people called themselves and albums of long ago stay as they are", async () => {
    const own = await event({ title: "Named by hand" });
    await sync(own.id);
    photos.folders.get((await photoRow(own.id))!.folder_id!)!.name = "Our best evening";
    await change(own.id, { category_id: await category("Sports") });
    for (let i = 0; i < 2; i++) await sync(own.id);
    expect(await album(own.id)).toBe("Our best evening");

    // Called with its type by hand already: known as it is.
    const typed = await event({ title: "Typed by hand" });
    await sync(typed.id);
    photos.folders.get((await photoRow(typed.id))!.folder_id!)!.name = "2097-02-10 Typed by hand (Sport)";
    await change(typed.id, { category_id: await category("Sports") });
    await sync(typed.id);
    expect(await album(typed.id)).toBe("2097-02-10 Typed by hand (Sport)");

    const old = await event({ title: "Old", starts_at: hoursFromNow(-24 * 20), status: "completed" }, null);
    await change(old.id, { category_id: await category("Sports") });
    const day = (await admin.from("events").select("starts_at").eq("id", old.id).single()).data!.starts_at.slice(0, 10);
    const f = await photos.ensureFolder(["Public Events", semesterFolderName(day), `${day} Old`]);
    await admin.from("event_photo_folders").upsert({ event_id: old.id, folder_id: f.id, folder_url: f.url, folder_path: `Public Events/${semesterFolderName(day)}/${day} Old` }, { onConflict: "event_id" });
    await run("drive.count_photos", old.id);
    expect(await album(old.id)).toBe(`${day} Old`);
  });

  const nameOf = async (id: string) => photos.folders.get((await photoRow(id))!.folder_id!)!.name;

  it("somebody's folder has the new name already: the album keeps its own, stays usable, and goes on once that is gone", async () => {
    const e = await event({ title: "Taken" });
    await sync(e.id);
    const theirs = await photos.ensureFolder(["Public Events", "2096 WiSe", "2097-02-10 Taken (Sport)"]);
    await change(e.id, { category_id: await category("Sports") });
    await sync(e.id);
    expect(await album(e.id)).toBe("2097-02-10 Taken");
    expect(await photoRow(e.id)).toMatchObject({ drive_problem: "name_taken", wanted_name: "2097-02-10 Taken" });
    expect((await photoRow(e.id))!.folder_url).not.toBeNull();
    // Another title: the same guard; and a move to a semester with such a folder.
    const summer = await photos.ensureFolder(["Public Events", "2097 SoSe", "2097-04-02 Taken (Sport)"]);
    await change(e.id, { starts_at: "2097-04-02T18:00:00Z" });
    await sync(e.id);
    expect(pathOf(photos, (await photoRow(e.id))!.folder_id!)).toBe("Public Events/2096 WiSe/2097-02-10 Taken");
    expect((await photoRow(e.id))!.drive_problem).toBe("name_taken");
    photos.folders.delete(theirs.id);
    photos.folders.delete(summer.id);
    await sync(e.id);
    expect(pathOf(photos, (await photoRow(e.id))!.folder_id!)).toBe("Public Events/2097 SoSe/2097-04-02 Taken (Sport)");
    expect((await photoRow(e.id))!.drive_problem).toBeNull();
  });

  it("a folder made next to a namesake on purpose: that was about that one only", async () => {
    const e = await event({ title: "On purpose" });
    await photos.ensureFolder(["Public Events", "2096 WiSe", "2097-02-10 On purpose"]);
    expect(await ensure(e.id)).toEqual({ stopped: "namesake" });
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: e.id, kind: "photos", choice: "new" })).ok).toBe(true);
    await ensure(e.id);
    expect(await photoRow(e.id)).toMatchObject({ allow_namesake: true, drive_problem: null });
    // Another type, then another semester: somebody's folder there counts as ever.
    const typed = await photos.ensureFolder(["Public Events", "2096 WiSe", "2097-02-10 On purpose (Sport)"]);
    await change(e.id, { category_id: await category("Sports") });
    await ensure(e.id);
    expect(await album(e.id)).toBe("2097-02-10 On purpose");
    expect((await photoRow(e.id))!.drive_problem).toBe("name_taken");
    photos.folders.delete(typed.id);
    await ensure(e.id);
    expect(await album(e.id)).toBe("2097-02-10 On purpose (Sport)");
    const summer = await photos.ensureFolder(["Public Events", "2097 SoSe", "2097-04-02 On purpose (Sport)"]);
    await change(e.id, { starts_at: "2097-04-02T18:00:00Z" });
    await ensure(e.id);
    expect(pathOf(photos, (await photoRow(e.id))!.folder_id!)).toBe("Public Events/2096 WiSe/2097-02-10 On purpose (Sport)");
    photos.folders.delete(summer.id);
    await ensure(e.id);
    expect(pathOf(photos, (await photoRow(e.id))!.folder_id!)).toBe("Public Events/2097 SoSe/2097-04-02 On purpose (Sport)");
    expect((await photoRow(e.id))!.drive_problem).toBeNull();
  });

  it.each(["container", "workspace", "own", "other"] as const)("a folder of the new name with a stamp (%s): only another event's own album is no obstacle", async (which) => {
    const e = await event({ title: `Stamped ${which}` });
    const other = await event({ title: "Somebody else's" });
    const stamp = { container: { eventId: null, kind: "container" }, workspace: { eventId: other.id, kind: "workspace" }, own: { eventId: e.id, kind: "photos" }, other: { eventId: other.id, kind: "photos" } }[which] as DriveStamp;
    await ensure(e.id);
    const there = await photos.ensureFolder(["Public Events", "2096 WiSe", `2097-02-10 Stamped ${which} (Sport)`]);
    photos.folders.get(there.id)!.stamp = stamp;
    await change(e.id, { category_id: await category("Sports") });
    await ensure(e.id);
    expect(await album(e.id)).toBe(`2097-02-10 Stamped ${which}${which === "other" ? " (Sport)" : ""}`);
    expect((await photoRow(e.id))!.drive_problem).toBe(which === "other" ? null : "name_taken");
  });

  it.each(["container", "other"] as const)("… and the same when an album is made (%s)", async (which) => {
    const e = await event({ title: `Made ${which}` });
    const other = await event({ title: "Somebody else's" });
    const there = await photos.ensureFolder(["Public Events", "2096 WiSe", `2097-02-10 Made ${which}`]);
    photos.folders.get(there.id)!.stamp = which === "other" ? { eventId: other.id, kind: "photos" } : { eventId: null, kind: "container" };
    await ensure(e.id);
    expect(await photoRow(e.id)).toMatchObject(which === "other" ? { drive_problem: null } : { drive_problem: "namesake", folder_id: null, candidate_id: null });
  });

  it.each(["bound to a third", "its event has another", "agree"] as const)("the stamp of another event, and what is stored: %s", async (which) => {
    const [b, c] = [await event({ title: "B" }), await event({ title: "C" })];
    const run = async (title: string, name: string) => {
      const e = await event({ title });
      return { e, name: `2097-02-10 ${title}${name}` };
    };
    const place = async (name: string) => {
      const x = await photos.ensureFolder(["Public Events", "2096 WiSe", name]);
      photos.folders.get(x.id)!.stamp = { eventId: b.id, kind: "photos" };
      const y = await photos.ensureFolder(["Public Events", "2096 WiSe", `Elsewhere ${x.id}`]);
      const [owner, folder] = which === "bound to a third" ? [c.id, x] : which === "agree" ? [b.id, x] : [b.id, y];
      expect((await admin.from("event_photo_folders").upsert({ event_id: owner, folder_id: folder.id, folder_url: folder.url }, { onConflict: "event_id" })).error).toBeNull();
    };
    const fine = which === "agree";
    // Made …
    const made = await run("Disagree made", "");
    await place(made.name);
    await ensure(made.e.id);
    expect(await photoRow(made.e.id)).toMatchObject(fine ? { drive_problem: null } : { drive_problem: "namesake", folder_id: null, candidate_id: null });
    // … and renamed.
    const named = await run("Disagree named", " (Sport)");
    await ensure(named.e.id);
    await place(named.name);
    await change(named.e.id, { category_id: await category("Sports") });
    await ensure(named.e.id);
    expect(await album(named.e.id)).toBe(fine ? named.name : "2097-02-10 Disagree named");
    expect((await photoRow(named.e.id))!.drive_problem).toBe(fine ? null : "name_taken");
  });

  it("two events of the same name and day keep an album each, also with a type", async () => {
    const [a, b] = [await event({ title: "Both" }), await event({ title: "Both" })];
    for (const e of [a, b]) await sync(e.id);
    for (const e of [a, b]) await change(e.id, { category_id: await category("Sports") });
    for (const e of [a, b]) await sync(e.id);
    expect([await album(a.id), await album(b.id)]).toEqual(["2097-02-10 Both (Sport)", "2097-02-10 Both (Sport)"]);
    expect((await photoRow(a.id))!.folder_id).not.toBe((await photoRow(b.id))!.folder_id);
  });

  it("the answer to a renaming got lost: known the next time, and the next type follows", async () => {
    const e = await event({ title: "Lost" });
    await sync(e.id);
    await change(e.id, { category_id: await category("Sports") });
    const patch = photos.patchNode.bind(photos);
    photos.patchNode = async (...x: Parameters<typeof patch>) => {
      await patch(...x);
      throw new DriveBusyError("503");
    };
    await expect(ensure(e.id)).rejects.toThrow(/503/);
    photos.patchNode = patch;
    await ensure(e.id);
    expect((await photoRow(e.id))!.wanted_name).toBe("2097-02-10 Lost (Sport)");
    await change(e.id, { category_id: await category("Party & Nightlife") });
    await ensure(e.id);
    expect(await album(e.id)).toBe("2097-02-10 Lost (Party)");
  });

  it("no type for an event that was cancelled meanwhile, an imported one, or a name the app is not known to have written", async () => {
    const make = async (title: string) => {
      const e = await event({ title });
      await sync(e.id);
      await change(e.id, { category_id: await category("Sports") });
      return e;
    };
    const cancelled = await make("Called off");
    await change(cancelled.id, { status: "cancelled" });
    const imported = await make("Imported");
    await change(imported.id, { source: "bot_archive" });
    const before = await make("Of before");
    await admin.from("event_photo_folders").update({ app_named_id: null, wanted_name: null }).eq("event_id", before.id);
    for (const e of [cancelled, imported, before]) for (let i = 0; i < 2; i++) await ensure(e.id);
    expect([await nameOf(cancelled.id), await nameOf(imported.id), await nameOf(before.id)]).toEqual(["2097-02-10 Called off", "2097-02-10 Imported", "2097-02-10 Of before"]);
  });

  it("only the ending changes, not what an older name says before it", async () => {
    const e = await event({ title: "Trip to Prague 10.02.2097" });
    await sync(e.id);
    const old = "2097-02-10 Trip to Prague 10.02.2097";
    photos.folders.get((await photoRow(e.id))!.folder_id!)!.name = old;
    await admin.from("event_photo_folders").update({ wanted_name: old }).eq("event_id", e.id);
    await change(e.id, { category_id: await category("Sports") });
    for (let i = 0; i < 2; i++) await sync(e.id);
    expect(await album(e.id)).toBe(`${old} (Sport)`);
  });

  it("14 days count from the end of a trip; the count for the Events team is what is looked at; edits meet in one job", async () => {
    await kind(async (id) => {
      const days = (n: number) => hoursFromNow(-24 * n);
      const inside = await event({ title: "Just inside", starts_at: days(16), ends_at: days(13), status: "completed" }, null);
      const outside = await event({ title: "Just outside", starts_at: days(18), ends_at: days(15), status: "completed" }, null);
      const members = await event({ title: "Own people" }, null);
      await change(members.id, { audience: "members" });
      for (const e of [inside, outside, members]) {
        await change(e.id, { format_id: id });
        const f = await photos.ensureFolder(["Public Events", `Own ${e.id}`]);
        await admin.from("event_photo_folders").upsert({ event_id: e.id, folder_id: f.id, folder_url: f.url, app_named_id: f.id }, { onConflict: "event_id" });
        await admin.from("jobs").delete().eq("event_id", e.id);
      }
      const events = await as(USERS.events);
      expect((await events.rpc("album_rename_counts")).data!.find((r) => r.format_id === id)?.albums).toBe(1);
      expect((await (await as(USERS.oc)).rpc("album_rename_counts")).data).toEqual([]);
      for (const t of ["Culture", "Party", "Sport"]) expect((await events.from("event_formats").update({ album_type: t }).eq("id", id)).error).toBeNull();
      expect([await waiting(inside.id), await waiting(outside.id), await waiting(members.id)]).toEqual([1, 0, 0]);
    });
  });

  it.each(["2097-02-10 Twin", "2097-02-10 Twin (Party)"])("one made by hand and called %s is not doubled", async (name) => {
    const e = await event({ title: "Twin" });
    await change(e.id, { category_id: await category("Sports") });
    await photos.ensureFolder(["Public Events", "2096 WiSe", name]);
    expect(await ensure(e.id)).toEqual({ stopped: "namesake" });
    expect((await photoRow(e.id))!.folder_id).toBeNull();
  });
});

describe("renamed, moved, cancelled", () => {
  it("a rename keeps the folder and what is in it, photos too", async () => {
    const e = await event({ title: "Old name" });
    await sync(e.id);
    const [w, p] = [(await wsRow(e.id))!.folder_id!, (await photoRow(e.id))!.folder_id!];
    ws.addFile(w, "route.pdf");
    photos.addFile(p, "1.jpg");
    await change(e.id, { title: "New name" });
    await sync(e.id);
    expect([pathOf(ws, w), pathOf(photos, p)]).toEqual([`Local Events/${series.name}/2096 WiSe - 2097-02-10 New name`, "Public Events/2096 WiSe/2097-02-10 New name"]);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: w, folder_path: `Local Events/${series.name}/2096 WiSe - 2097-02-10 New name` });
    expect(eventFolders(ws)).toHaveLength(1);
    expect(eventFolders(photos)).toHaveLength(1);
  });

  it("across 1 April: the workspace is renamed in its series, the album moves to the new semester, both with their files", async () => {
    const e = await event({ title: "Spring trip", starts_at: "2097-03-30T10:00:00Z" });
    await sync(e.id);
    const [w, p] = [(await wsRow(e.id))!.folder_id!, (await photoRow(e.id))!.folder_id!];
    ws.addFile(w, "route.pdf");
    photos.addFile(p, "1.jpg");
    await change(e.id, { starts_at: "2097-04-02T10:00:00Z" });
    await sync(e.id);
    expect([pathOf(ws, w), pathOf(photos, p)]).toEqual([`Local Events/${series.name}/2097 SoSe - 2097-04-02 Spring trip`, "Public Events/2097 SoSe/2097-04-02 Spring trip"]);
    expect([ws.files.get(w), photos.files.get(p)]).toEqual([["route.pdf"], ["1.jpg"]]);
    expect((await photoRow(e.id))!.folder_id).toBe(p);
  });

  it("a move that would change who can open the folder is not made; the Docs go on, and the choice waits", async () => {
    const e = await event({ title: "Shared" });
    await sync(e.id);
    const w = (await wsRow(e.id))!.folder_id!;
    const open = await ws.ensureFolder(["Hikes", "Walks"]);
    const walks = await newSeries("Hikes", { folder_choice: open.id });
    ws.folders.get(open.id)!.shared = ["guest:reader"];
    expect((await (await as(USERS.oc)).rpc("choose_event_series", { event: e.id, series: await seriesAt(walks.id) })).error).toBeNull();
    await change(e.id, { starts_at: "2097-02-12T10:00:00Z" });
    await sync(e.id);
    expect(pathOf(ws, w)).toBe(`Local Events/${series.name}/2096 WiSe - 2097-02-12 Shared`);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: w, drive_problem: "access", series_id: walks.id });
    expect(await info(e.id)).toContain("12 Feb");
    ws.folders.get(open.id)!.shared = [];
    await sync(e.id);
    expect(pathOf(ws, w)).toBe("Hikes/Walks/2096 WiSe - 2097-02-12 Shared");
    expect(await wsRow(e.id)).toMatchObject({ drive_problem: null, parent_id: open.id });
    // The album says it is a hike now, stays in its semester, and has the same guard for that.
    const p = (await photoRow(e.id))!.folder_id!;
    expect(pathOf(photos, p)).toBe("Public Events/2096 WiSe/2097-02-12 Shared (Hike)");
    const summer = await photos.ensureFolder(["Public Events", "2097 SoSe"]);
    photos.folders.get(summer.id)!.shared = ["guest:reader"];
    await change(e.id, { starts_at: "2097-04-02T10:00:00Z" });
    await sync(e.id);
    expect(pathOf(photos, p)).toBe("Public Events/2096 WiSe/2097-04-02 Shared (Hike)");
    expect((await photoRow(e.id))!.drive_problem).toBe("access");
  });

  it.each(["category", "series"] as const)("the folder of a %s: exactly the expected one, or nothing new goes into it", async (which) => {
    const first = await event({ title: "First" });
    await sync(first.id);
    const name = which === "series" ? series.name : "Local Events";
    const id = [...ws.folders].find(([, f]) => f.name === name)![0];
    const folder = ws.folders.get(id)!;
    const parent = folder.parent;
    const fails = async (why: RegExp) => {
      const e = await event();
      await expect(sync(e.id)).rejects.toThrow(why);
      expect((await wsRow(e.id))!.folder_id).toBeNull();
    };
    folder.trashed = true;
    // Another one of that name does not take its place.
    ws.folders.set("namesake", { parent, name });
    await fails(/is in the bin/);
    folder.trashed = false;
    folder.parent = (await ws.ensureFolder(["Archive"])).id;
    await fails(/was moved/);
    folder.parent = parent;
    folder.shared = ["guest:reader"];
    await fails(/shared with more people/);
    folder.shared = [];
    folder.stamp = { eventId: first.id, kind: "workspace" };
    await fails(/event's own folder/);
    ws.folders.delete(id);
    await fails(/is gone/);
  });

  it("a category found by name the first time: the same rules", async () => {
    const hikes = await ws.ensureFolder(["Hikes"]);
    ws.folders.get(hikes.id)!.shared = ["guest:reader"];
    const other = await event();
    const e = await event({}, (await newSeries("Hikes")).id);
    await expect(sync(e.id)).rejects.toThrow(/shared with more people/);
    ws.folders.get(hikes.id)!.shared = [];
    await admin.from("event_workspaces").update({ folder_id: hikes.id }).eq("event_id", other.id);
    await expect(sync(e.id)).rejects.toThrow(/event's own folder/);
    await admin.from("event_workspaces").update({ folder_id: null }).eq("event_id", other.id);
    ws.folders.set("hikes-2", { parent: ws.root, name: "Hikes" });
    await expect(sync(e.id)).rejects.toThrow(/2 folders that may be "Hikes"/);
  });

  it("a workspace open to people outside the drive gets no export until that is undone", async () => {
    const e = await event();
    await sync(e.id);
    const w = (await wsRow(e.id))!;
    const before = ws.docs.get(w.info_doc_id!)!.html;
    // Put by hand under a folder that is shared more widely.
    const open = await ws.ensureFolder(["Partners"]);
    ws.folders.get(open.id)!.shared = ["guest:reader"];
    ws.folders.get(w.folder_id!)!.parent = open.id;
    await change(e.id, { title: "Another title" });
    expect(await sync(e.id)).toEqual({ stopped: "shared" });
    expect(ws.docs.get(w.info_doc_id!)!.html).toBe(before);
    ws.folders.get(open.id)!.shared = [];
    // The team may edit its own folder: no new reader.
    ws.folders.get(w.folder_id!)!.shared = ["members:writer"];
    await sync(e.id);
    expect(await info(e.id)).toContain("Another title");
    // Drive does not say who: unknown counts as too many.
    ws.readers = async () => [];
    expect(await sync(e.id)).toEqual({ stopped: "shared" });
  });

  it("copying gives nobody access: restricted files stay behind, old exports too, and the source must be that event's", async () => {
    const [from, to] = [await event({ title: "Run one" }), await event({ title: "Run two", starts_at: "2097-03-10T18:00:00Z" })];
    await sync(from.id);
    const src = (await wsRow(from.id))!.folder_id!;
    for (const f of ["map.png", "bank.pdf"]) ws.addFile(src, f);
    ws.only.set(`${src}/bank.pdf`, ["board:reader"]);
    const secret = await ws.ensureChild(src, "Board");
    ws.addFile(secret.id, "salary.pdf");
    ws.only.set(secret.id, ["board:reader"]);
    ws.docs.set(`listed-${src}`, { folder: src, name: "Renamed export", html: "SECRET" });
    ws.docs.set("not-listed", { folder: src, name: "Event info", html: "SECRET" });
    ws.docs.set("plan", { folder: src, name: "Plan", html: "ours" });
    await admin.from("drive_old_exports").insert({ file_id: `listed-${src}`, event_id: from.id, kind: "info" });
    const res = await run("drive.workspace_copy", to.id, { from_event_id: from.id });
    expect(res).toMatchObject({ copied: 2, left_out: 2 });
    expect((await wsRow(to.id))!.copy_left_out).toBe(2);
    const into = async () => (await ws.listFiles(res.into as string)).map((f) => f.name).sort();
    expect(await into()).toEqual(["Plan", "map.png"]);
    // The plan of that run: a choice of its own.
    expect(await run("drive.workspace_copy", to.id, { from_event_id: from.id, with_plan: true })).toMatchObject({ copied: 1 });
    expect(await into()).toEqual(["Event plan and handover", "Plan", "map.png"]);
    // It is no candidate for this event's own.
    await sync(to.id);
    expect(await wsRow(to.id)).toMatchObject({ file_problems: {}, plan_found: [] });
    expect((await P.copyWorkspaceMaterial(await actionContext(USERS.oc), { event_id: to.id, from_event_id: from.id, with_plan: true })).ok).toBe(true);
    expect((await admin.from("jobs").select("payload").eq("event_id", to.id).eq("kind", "drive.workspace_copy").single()).data!.payload).toMatchObject({ with_plan: true });
    ws.folders.get(src)!.parent = "outside";
    expect(await run("drive.workspace_copy", to.id, { from_event_id: from.id })).toEqual({ skipped: "no source workspace" });
    await admin.from("drive_old_exports").delete().eq("event_id", from.id);
  });

  it("copies are known by their originals: same names, a lost answer, again; access for a while is no access", async () => {
    const [from, to] = [await event({ title: "Copy one" }), await event({ title: "Copy two", starts_at: "2097-03-10T18:00:00Z" })];
    await sync(from.id);
    const src = (await wsRow(from.id))!.folder_id!;
    const put = (id: string, more: object = {}) => void ws.docs.set(id, { folder: src, name: "Plan", html: id, ...more });
    ["plan-a", "plan-b", "for-a-while", "no-copy"].forEach((id) => put(`${id}-${src}`, id === "no-copy" ? { noCopy: true } : {}));
    ws.only.set(`for-a-while-${src}`, ["members:reader~until 2097-04-01T00:00:00Z", "oc:writer"]);
    const sub = await ws.ensureChild(src, "Maps");
    put(`map-${src}`, { folder: sub.id });
    const copy = () => run("drive.workspace_copy", to.id, { from_event_id: from.id });
    const copies = () => [...ws.docs.values()].filter((d) => d.stamp?.kind === "copy" && !d.trashed && d.name !== "Event plan and handover").map((d) => d.html.replace(`-${src}`, "")).sort();
    ws.lagging = true;
    const real = ws.copyFile.bind(ws);
    ws.copyFile = async (...a) => {
      ws.copyFile = real;
      await real(...a);
      throw new Error("the answer got lost");
    };
    await expect(copy()).rejects.toThrow(/answer got lost/);
    await expect(copy()).rejects.toThrow(/copied just now/);
    expect([...ws.docs.values()].filter((d) => d.stamp?.kind === "copy")).toHaveLength(1);
    ws.settleListings();
    expect(await copy()).toMatchObject({ left_out: 2 });
    // Two different files of one name, both there, once each; the folder too.
    expect(copies()).toEqual(["map", "plan-a", "plan-b"]);
    expect(await copy()).toMatchObject({ copied: 0, left_out: 2 });
    expect(copies()).toHaveLength(3);
    expect([...ws.folders.values()].filter((f) => f.stamp?.kind === "copy")).toHaveLength(2);
    // The team's from here on: the next run may copy them on.
    const third = await event({ title: "Copy three", starts_at: "2097-03-20T18:00:00Z" });
    expect(await run("drive.workspace_copy", third.id, { from_event_id: to.id })).toMatchObject({ copied: 3 });
    expect(((await wsRow(to.id))!.files as Array<{ name: string; app: boolean }>).find((f) => f.name.startsWith("From the run"))!.app).toBe(false);
  });

  it("copies belong to the workspace they were made for; one that was moved away or changed is shown, not made again", async () => {
    const [from, to] = [await event({ title: "Bound one" }), await event({ title: "Bound two", starts_at: "2097-03-10T18:00:00Z" })];
    await sync(from.id);
    const src = (await wsRow(from.id))!.folder_id!;
    for (const id of ["a", "b", "c"]) ws.docs.set(`${id}-${src}`, { folder: src, name: id, html: id });
    const copy = () => run("drive.workspace_copy", to.id, { from_event_id: from.id });
    const live = (name: string) => [...ws.docs].filter(([, d]) => d.stamp?.kind === "copy" && d.html === name && !d.trashed);
    expect(await copy()).toMatchObject({ copied: 3, left_out: 0, unclear: 0 });
    const old = (await wsRow(to.id))!.folder_id!;

    // Sorted into another folder of the workspace: still there.
    const sorted = await ws.ensureChild(old, "Sorted");
    live("a")[0]![1].folder = sorted.id;
    // Out of the workspace, and another event's stamp: neither counts as copied, neither is made again.
    const [b, c] = [live("b")[0]![1], live("c")[0]![1]];
    b.folder = ws.root;
    const stamp = c.stamp;
    c.stamp = { ...stamp!, eventId: from.id };
    expect(await copy()).toMatchObject({ copied: 0, left_out: 0, unclear: 2 });
    expect((await wsRow(to.id))!.copy_unclear).toBe(2);
    expect(live("b")).toHaveLength(1);
    // Another kind of file under the id.
    c.stamp = stamp;
    c.mime = "application/pdf";
    expect(await copy()).toMatchObject({ copied: 0, unclear: 2 });
    delete c.mime;
    b.folder = old;
    expect(await copy()).toMatchObject({ copied: 0, unclear: 0 });

    // The folder of the copies itself was moved away: nothing is made next to it.
    const [copies, f] = [...ws.folders].find(([, x]) => x.stamp?.kind === "copy")!;
    f.parent = ws.root;
    expect(await copy()).toMatchObject({ copied: 0, unclear: 1 });
    f.parent = old;

    // A new workspace instead of the old one: everything once more, in the new one.
    ws.folders.get(old)!.trashed = true;
    expect(await copy()).toEqual({ stopped: "trashed" });
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: to.id, kind: "workspace", choice: "new" })).ok).toBe(true);
    const res = await copy();
    expect(res).toMatchObject({ copied: 3, left_out: 0, unclear: 0 });
    expect(res.into).not.toBe(copies);
    const now = (await wsRow(to.id))!.folder_id!;
    expect(ws.folders.get(res.into as string)!.parent).toBe(now);
    expect((await ws.listFiles(res.into as string)).map((x) => x.name).sort()).toEqual(["a", "b", "c"]);
    expect(await copy()).toMatchObject({ copied: 0, unclear: 0 });
  });

  it("cancelled and confirmed again: the same folders, the info Doc says so, nothing deleted", async () => {
    const e = await event();
    await sync(e.id);
    const [w, p] = [(await wsRow(e.id))!, (await photoRow(e.id))!];
    await admin.from("jobs").delete().eq("event_id", e.id);
    await change(e.id, { status: "cancelled" });
    // The cancellation asks for the refresh by itself.
    expect((await admin.from("jobs").select("status").eq("idempotency_key", `drive.workspace_sync:${e.id}`)).data).toHaveLength(1);
    await sync(e.id);
    expect(await info(e.id)).toContain("This event is cancelled.");
    await change(e.id, { status: "confirmed" });
    await sync(e.id);
    expect(await info(e.id)).not.toContain("cancelled");
    expect(await wsRow(e.id)).toMatchObject({ folder_id: w.folder_id, info_doc_id: w.info_doc_id });
    expect((await photoRow(e.id))!.folder_id).toBe(p.folder_id);
    expect([...ws.folders.values(), ...photos.folders.values()].some((f) => f.trashed)).toBe(false);
  });
});

describe("clean names (lib/folderName.ts)", () => {
  it("what the folder says already is not in its name again; the title stays, and so does another day than the event's", async () => {
    const e = await event({ title: "Quiz  night — 10.02 WiSe96" });
    await sync(e.id);
    const [w, p] = [(await wsRow(e.id))!.folder_id!, (await photoRow(e.id))!.folder_id!];
    expect([ws.folders.get(w)!.name, photos.folders.get(p)!.name]).toEqual(["2096 WiSe - 2097-02-10 Quiz night", "2097-02-10 Quiz night"]);
    // Moved, but not in the title: nobody can say which is right.
    await change(e.id, { starts_at: "2097-02-11T18:00:00Z" });
    await sync(e.id);
    expect(photos.folders.get(p)!.name).toBe("2097-02-11 Quiz night — 10.02");
    expect((await admin.from("events").select("title").eq("id", e.id).single()).data!.title).toBe("Quiz  night — 10.02 WiSe96");
  });

  it("folders from before keep the name they have until their event changes", async () => {
    const e = await event({ title: "Old quiz – 10.02 WiSe96" }, null);
    const w = await ws.ensureFolder(["2096 WiSe", "2097-02-10 Old quiz – 10.02 WiSe96"]);
    const p = await photos.ensureFolder(["Public Events", "2096 WiSe", "2097-02-10 Old quiz – 10.02 WiSe96"]);
    await admin.from("event_workspaces").insert({ event_id: e.id, folder_id: w.id, folder_url: w.url, folder_path: "2096 WiSe/2097-02-10 Old quiz – 10.02 WiSe96" });
    await admin.from("event_photo_folders").insert({ event_id: e.id, folder_id: p.id, folder_url: p.url, folder_path: "Public Events/2096 WiSe/2097-02-10 Old quiz – 10.02 WiSe96" });
    for (let i = 0; i < 2; i++) await sync(e.id);
    expect([pathOf(ws, w.id), pathOf(photos, p.id)]).toEqual(["2096 WiSe/2097-02-10 Old quiz – 10.02 WiSe96", "Public Events/2096 WiSe/2097-02-10 Old quiz – 10.02 WiSe96"]);
    expect((await wsRow(e.id))!.folder_path).toBe("2096 WiSe/2097-02-10 Old quiz – 10.02 WiSe96");
    await change(e.id, { title: "New quiz – 10.02 WiSe96" });
    await sync(e.id);
    expect([pathOf(ws, w.id), pathOf(photos, p.id)]).toEqual(["2096 WiSe/2097-02-10 New quiz", "Public Events/2096 WiSe/2097-02-10 New quiz"]);
  });
});

describe("category / series / edition", () => {
  type Choice = { event_id: string; series_id?: string; category?: string; name?: string; once?: boolean };
  const choose = async (who: (typeof USERS)[keyof typeof USERS], i: Choice) => {
    const { error } = await (await as(who)).rpc("choose_event_series", { event: i.event_id, series: i.series_id, new_category: i.category, new_name: i.name, once: i.once });
    return error ? { ok: false as const, error: error.code === "42501" ? "forbidden" : "failed", message: error.message } : { ok: true as const };
  };

  it("without a series no workspace, but the album; the team chooses, a new one for a one-off too", async () => {
    const e = await event({ title: "Berlin / Potsdam" }, null);
    expect(await sync(e.id)).toEqual({ stopped: "series" });
    expect(ws.folders.size).toBe(0);
    expect((await photoRow(e.id))!.folder_id).toBeTruthy();
    expect(await choose(USERS.member, { event_id: e.id, category: "Weekend Trips", name: "x" })).toMatchObject({ ok: false, error: "forbidden" });
    expect((await (await as(USERS.member)).rpc("choose_event_series", { event: e.id, new_category: "Weekend Trips", new_name: "x" })).error?.code).toBe("42501");
    expect((await choose(USERS.oc, { event_id: e.id, category: "Parties", name: "x" })).ok).toBe(false);
    expect((await choose(USERS.oc, { event_id: e.id, category: "Weekend Trips", name: "  " })).ok).toBe(false);
    const name = `Berlin ${crypto.randomUUID().slice(0, 6)}x`;
    expect((await choose(USERS.oc, { event_id: e.id, category: "Weekend Trips", name: ` ${name.replace(" ", "  ")} ` })).ok).toBe(true);
    await sync(e.id);
    const row = (await wsRow(e.id))!;
    seriesIds.push(row.series_id!);
    expect(pathOf(ws, row.folder_id!)).toBe(`Weekend Trips/${name}/2096 WiSe - 2097-02-10 Berlin - Potsdam`);
    // The same name in other letters is the same series.
    const next = await event({}, null);
    await choose(USERS.events, { event_id: next.id, category: "Weekend Trips", name: name.toUpperCase() });
    expect((await wsRow(next.id))!.series_id).toBe(row.series_id);
    // Members read which series there are, not the ids of folders.
    const member = await as(USERS.member);
    expect((await member.from("drive_series").select("category, name").eq("id", row.series_id!)).data).toHaveLength(1);
    expect((await member.from("drive_series").select("folder_choice")).error).not.toBeNull();
    expect((await member.from("drive_series").insert({ category: "Hikes", name: "x" })).error).not.toBeNull();
  });

  /** A series of the app, with or without its place in Drive; gone after the test with what it belongs to. */
  const withSeries = async (more: object, f: (id: string, name: string) => Promise<void>) => {
    const { data, error } = await admin.from("event_formats").insert({ name: `Sample ${crypto.randomUUID().slice(0, 8)}x`, ...more }).select("id, name").single();
    expect(error).toBeNull();
    try {
      await f(data!.id, data!.name);
    } finally {
      await admin.from("events").update({ format_id: null }).eq("format_id", data!.id);
      await admin.from("event_formats").delete().eq("id", data!.id);
    }
  };
  const choice = async (id: string) => loadSeriesChoice(await as(USERS.oc), (await admin.from("events").select("*").eq("id", id).single()).data!, null);

  it("a series with a place: its runs go there by themselves, nobody is asked", async () => {
    await withSeries({ drive_series_id: series.id }, async (id) => {
      const [planned, later] = [await createEvent({ title: "Planned as a run", starts_at: "2097-02-10T18:00:00Z" }), await event({}, null)];
      created.push(planned.id);
      expect((await wsRow(planned.id))?.series_id ?? null).toBeNull();
      await change(planned.id, { format_id: id });
      await change(later.id, { format_id: id });
      for (const e of [planned, later]) {
        expect((await wsRow(e.id))!.series_id).toBe(series.id);
        await sync(e.id);
        expect((await wsRow(e.id))!.folder_path).toContain(`Local Events/${series.name}/`);
      }
      // Long over: neither made nor moved.
      const old = await event({ starts_at: "2025-02-10T18:00:00Z", status: "completed" }, null);
      await change(old.id, { format_id: id });
      expect((await wsRow(old.id))?.series_id ?? null).toBeNull();
    });
  });

  it("a series without a place: asked once, then every run that waits goes on; one that lies elsewhere stays", async () => {
    const [here, there] = [await newSeries(), await newSeries()];
    await withSeries({}, async (id, name) => {
      const [first, second, placed] = [await event({}, null), await event({}, null), await event({}, there.id)];
      await sync(placed.id);
      for (const e of [first, second, placed]) await change(e.id, { format_id: id });
      expect(await sync(second.id)).toEqual({ stopped: "series" });
      expect(await choice(second.id)).toMatchObject({ seriesId: id, suggestedId: id, place: null, category: "Local Events" });
      expect((await choose(USERS.oc, { event_id: first.id, series_id: id })).ok).toBe(false);
      expect((await choose(USERS.oc, { event_id: first.id, series_id: id, category: "Hikes" })).ok).toBe(true);
      const at = (await wsRow(first.id))!.series_id!;
      seriesIds.push(at);
      expect((await admin.from("drive_series").select("category, name").eq("id", at).single()).data).toEqual({ category: "Hikes", name });
      expect(await wsRow(second.id)).toMatchObject({ series_id: at, drive_problem: null });
      expect((await wsRow(placed.id))!.series_id).toBe(there.id);
      expect(here.id).not.toBe(at);
    });
  });

  it("a new one is a series everywhere; once: a place, no series; a name that is taken is said", async () => {
    const name = `Salt mine ${crypto.randomUUID().slice(0, 6)}x`;
    const [e, party, again] = [await event({}, null), await event({}, null), await event({}, null)];
    expect((await choose(USERS.oc, { event_id: e.id, category: "Day Trips", name })).ok).toBe(true);
    const { data: f } = await admin.from("event_formats").select("id, name, drive_series_id").eq("name", name).single();
    seriesIds.push(f!.drive_series_id!);
    expect((await admin.from("events").select("format_id").eq("id", e.id).single()).data!.format_id).toBe(f!.id);

    for (const more of [{ category: "Hikes" }, { category: "Day Trips", once: true }]) expect(await choose(USERS.oc, { event_id: party.id, name, ...more })).toMatchObject({ ok: false, message: expect.stringMatching(/choose it from the list/) });
    expect((await wsRow(party.id))?.series_id ?? null).toBeNull();

    const once = `Anniversary ${crypto.randomUUID().slice(0, 6)}x`;
    await change(party.id, { format_id: f!.id });
    expect((await choose(USERS.oc, { event_id: party.id, category: "Local Events", name: once, once: true })).ok).toBe(true);
    expect((await admin.from("events").select("format_id").eq("id", party.id).single()).data!.format_id).toBeNull();
    const place = (await wsRow(party.id))!.series_id!;
    seriesIds.push(place);
    expect((await admin.from("event_formats").select("id").eq("name", once)).data).toEqual([]);
    // Another event takes it over by no way, whoever asks; not even as a new series of that name.
    for (const who of [USERS.helper, USERS.oc, USERS.events])
      for (const more of [{}, { once: true }]) expect(await choose(who, { event_id: again.id, category: "Local Events", name: once.toUpperCase(), ...more })).toMatchObject({ ok: false, message: expect.stringMatching(/first say there that it may come again/) });
    expect((await wsRow(again.id))?.series_id ?? null).toBeNull();
    expect((await admin.from("event_formats").select("id").eq("drive_series_id", place)).data).toEqual([]);
    // It comes again after all: said on the event itself, then it is there to choose, in the same place.
    expect((await choose(USERS.oc, { event_id: party.id, category: "Local Events", name: once })).ok).toBe(true);
    const { data: now } = await admin.from("event_formats").select("id").eq("drive_series_id", place).single();
    expect((await choose(USERS.helper, { event_id: again.id, series_id: now!.id })).ok).toBe(true);
    expect([(await wsRow(party.id))!.series_id, (await wsRow(again.id))!.series_id]).toEqual([place, place]);
    // Only through the function: nobody writes a place.
    expect((await (await as(USERS.events)).from("event_formats").update({ drive_series_id: null } as never).eq("id", f!.id)).error?.code).toBe("42501");
  });

  it("two series merged: the place goes along, or the runs ahead go to the one that stays", async () => {
    const [a, b] = [await newSeries(), await newSeries()];
    const events = await as(USERS.events);
    await withSeries({ drive_series_id: a.id }, (from) =>
      withSeries({}, async (into) => {
        const e = await event({}, null);
        await change(e.id, { format_id: from });
        expect((await events.rpc("merge_formats", { from_format: from, into_format: into })).error).toBeNull();
        expect((await admin.from("event_formats").select("drive_series_id").eq("id", into).single()).data!.drive_series_id).toBe(a.id);
        expect((await wsRow(e.id))!.series_id).toBe(a.id);
        await withSeries({ drive_series_id: b.id }, async (third) => {
          expect((await events.rpc("merge_formats", { from_format: into, into_format: third })).error).toBeNull();
          expect((await wsRow(e.id))!.series_id).toBe(b.id);
        });
      })
    );
  });

  const jobsOf = async (id: string) => (await admin.from("jobs").select("id").eq("event_id", id)).data!.length;
  /** The place an event has, and where its folder lies. */
  const lies = async (id: string) => {
    const w = (await wsRow(id))!;
    return [w.series_id, w.folder_id && pathOf(ws, w.folder_id).split("/").slice(0, 2).join("/")];
  };
  const at = (s: { id: string; name: string }, area = "Local Events") => [s.id, `${area}/${s.name}`];

  it("a series that gets its place, or is given to an event: no work for one that has started, is over, cancelled or imported", async () => {
    await withSeries({}, async (id) => {
      const mk = (over: object) => event(over, null);
      const quiet = [
        await mk({ starts_at: "2025-02-10T18:00:00Z", status: "completed" }),
        await mk({ starts_at: hoursFromNow(-48), status: "completed" }),
        await mk({ starts_at: hoursFromNow(-1) }),
        await mk({ status: "cancelled" }),
        await mk({}),
      ];
      await change(quiet.at(-1)!.id, { source: "bot_archive" });
      const ahead = await mk({});
      for (const e of [...quiet, ahead]) await change(e.id, { format_id: id });
      const before = await Promise.all(quiet.map((e) => jobsOf(e.id)));
      expect((await admin.from("event_formats").update({ drive_series_id: series.id }).eq("id", id)).error).toBeNull();
      expect((await wsRow(ahead.id))!.series_id).toBe(series.id);
      for (const e of quiet) {
        expect((await wsRow(e.id))?.series_id ?? null).toBeNull();
        await change(e.id, { format_id: null });
        await change(e.id, { format_id: id });
        expect((await wsRow(e.id))?.series_id ?? null).toBeNull();
      }
      expect(await Promise.all(quiet.map((e) => jobsOf(e.id)))).toEqual(before);
    });
  });

  it("the folder of an event that has started stays, also if somebody chooses, and if the job comes late", async () => {
    const other = await newSeries("Hikes");
    const e = await event();
    await sync(e.id);
    // Chosen while it was ahead, run after it began; or cancelled in between.
    for (const late of [{ starts_at: hoursFromNow(-1) }, { status: "cancelled" }]) {
      await change(e.id, { starts_at: "2097-02-10T18:00:00Z", status: "confirmed" });
      expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
      expect(await lies(e.id)).toEqual([other.id, `Local Events/${series.name}`]);
      await change(e.id, late);
      await sync(e.id);
      expect((await lies(e.id))[1]).toBe(`Local Events/${series.name}`);
    }
    await change(e.id, { starts_at: hoursFromNow(-1), status: "confirmed" });
    await sync(e.id);
    expect(await lies(e.id)).toEqual(at(series));
    const jobs = await jobsOf(e.id);
    for (const who of [USERS.oc, USERS.events]) expect(await choose(who, { event_id: e.id, series_id: await seriesAt(other.id) })).toMatchObject({ ok: false, message: expect.stringMatching(/has started: its folder stays/) });
    expect([await lies(e.id), await jobsOf(e.id)]).toEqual([at(series), jobs]);
    // Afterwards, without a folder: the team notes the place, and nothing is made before somebody asks. "completed" counts whatever the date.
    const synced = async (id: string) => (await admin.from("jobs").select("id").eq("event_id", id).eq("kind", "drive.workspace_sync")).data!.length;
    for (const over of [{ starts_at: hoursFromNow(-1) }, { starts_at: "2025-02-10T18:00:00Z", status: "completed" as const }, { status: "completed" as const }]) {
      const bare = await event(over, null);
      const input = { event_id: bare.id, series_id: await seriesAt(other.id) };
      const before = await synced(bare.id);
      expect(await choose(USERS.helper, input)).toMatchObject({ ok: false, message: expect.stringMatching(/its OC or the Events team says it/) });
      expect((await choose(USERS.oc, input)).ok).toBe(true);
      expect([(await wsRow(bare.id))!.series_id, await synced(bare.id)]).toEqual([other.id, before]);
      expect((await (await as(USERS.oc)).rpc("request_workspace_sync", { event: bare.id })).error).toBeNull();
      expect(await synced(bare.id)).toBe(before + 1);
      await sync(bare.id);
      expect(await lies(bare.id)).toEqual(at(other, "Hikes"));
      expect(await choose(USERS.oc, { event_id: bare.id, series_id: await seriesAt(series.id) })).toMatchObject({ ok: false, message: expect.stringMatching(/its folder stays/) });
    }
    // Done, though its date is still ahead: a move on its way does not happen.
    const done = await event();
    await sync(done.id);
    expect((await choose(USERS.oc, { event_id: done.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
    await change(done.id, { status: "completed" });
    await sync(done.id);
    expect(await lies(done.id)).toEqual(at(series));
  });

  it("no series any more, or one without a place: nothing of the one before drives the folder", async () => {
    const other = await newSeries("Hikes");
    await withSeries({}, async (unbound) => {
      for (const next of [null, unbound]) {
        // A folder there: it stays, and a move on its way does not happen.
        const e = await event();
        await sync(e.id);
        expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
        await change(e.id, { format_id: next });
        expect(await lies(e.id)).toEqual(at(series));
        await sync(e.id);
        expect(await lies(e.id)).toEqual(at(series));
        // None yet: asked again, and none is made meanwhile.
        const bare = await event({}, null);
        expect((await choose(USERS.oc, { event_id: bare.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
        await change(bare.id, { format_id: next });
        expect(await wsRow(bare.id)).toMatchObject({ series_id: null, folder_id: null });
        expect(await sync(bare.id)).toEqual({ stopped: "series" });
      }
    });
  });

  describe("an event that has started or is over: a folder only for who asks", () => {
    const LATE = [["started", { starts_at: hoursFromNow(-1) }], ["completed", { status: "completed" }], ["long over", { starts_at: "2025-02-10T18:00:00Z", status: "completed" }]] as const;
    const made = () => ws.folders.size;

    it.each(LATE)("%s: a job from before makes nothing, also after the series is chosen; asked for, it is made once", async (_, late) => {
      const place = await newSeries("Hikes");
      const e = await event({}, null);
      // Queued while it was ahead, still waiting.
      await ask(e.id);
      expect(await jobsOf(e.id)).toBeGreaterThan(0);
      await change(e.id, late);
      const none = made();
      expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(place.id) })).ok).toBe(true);
      for (let i = 0; i < 2; i++) await sync(e.id);
      expect([made(), (await wsRow(e.id))!.folder_id, (await wsRow(e.id))!.reserved_id]).toEqual([none, null, null]);
      expect((await admin.from("drive_containers").select("folder_id").eq("root_id", ws.root).eq("path", `series:${place.id}`)).data).toEqual([]);

      const request = async (who: (typeof USERS)[keyof typeof USERS]) => P.syncWorkspace(await actionContext(who), { event_id: e.id });
      expect(await request(USERS.helper)).toMatchObject({ ok: false, message: expect.stringMatching(/its OC or the Events team asks/) });
      expect((await wsRow(e.id))!.asked_for).toBe(false);
      expect((await request(USERS.oc)).ok).toBe(true);
      for (let i = 0; i < 2; i++) await sync(e.id);
      expect(eventFolders(ws)).toHaveLength(1);
      expect([await lies(e.id), (await wsRow(e.id))!.asked_for]).toEqual([at(place, "Hikes"), false]);
      // There: everything as usual, also for helpers; and the request is used up.
      expect((await request(USERS.helper)).ok).toBe(true);
      await change(e.id, { title: "Called otherwise" });
      await sync(e.id);
      expect(pathOf(ws, (await wsRow(e.id))!.folder_id!)).toContain("Called otherwise");
      ws.folders.get((await wsRow(e.id))!.folder_id!)!.trashed = true;
      await sync(e.id);
      expect([(await wsRow(e.id))!.drive_problem, eventFolders(ws).length]).toEqual(["trashed", 1]);
      const again = async (who: (typeof USERS)[keyof typeof USERS]) => P.resolveEventFolder(await actionContext(who), { event_id: e.id, kind: "workspace", choice: "new" });
      expect(await again(USERS.helper)).toMatchObject({ ok: false, message: expect.stringMatching(/its OC or IT asks/) });
      expect((await again(USERS.oc)).ok).toBe(true);
      await sync(e.id);
      expect(await wsRow(e.id)).toMatchObject({ drive_problem: null, asked_for: false });
      expect(eventFolders(ws)).toHaveLength(2);
    });

    it("begins between the look and the reservation: none is made", async () => {
      const e = await event();
      const real = ws.newFolderId.bind(ws);
      const spy = vi.spyOn(ws, "newFolderId").mockImplementationOnce(async () => {
        await change(e.id, { starts_at: hoursFromNow(-1) });
        return real();
      });
      try {
        await sync(e.id);
      } finally {
        spy.mockRestore();
      }
      expect(await wsRow(e.id)).toMatchObject({ folder_id: null, reserved_id: null });
      expect(eventFolders(ws)).toEqual([]);
    });

    it.each([true, false])("reserved before the start, the answer lost: found if it is there (%s), never made anew", async (there) => {
      const e = await event();
      const id = await ws.newFolderId();
      if (there) {
        await sync(e.id);
        const f = (await wsRow(e.id))!.folder_id!;
        await admin.from("event_workspaces").update({ folder_id: null, folder_url: null, folder_path: null, parent_id: null, reserved_id: f }).eq("event_id", e.id);
      } else await admin.from("event_workspaces").update({ reserved_id: id }).eq("event_id", e.id);
      await change(e.id, { starts_at: hoursFromNow(-1) });
      const before = ws.folders.size;
      await sync(e.id);
      expect(ws.folders.size).toBe(before);
      expect(await lies(e.id)).toEqual(there ? at(series) : [series.id, null]);
    });

    it.each(["another series", "a merge"])("asked for, put off, then in another place by %s: the old request makes nothing after the new start", async (how) => {
      const [a, b] = [await newSeries("Hikes"), await newSeries("Day Trips")];
      await withSeries({ drive_series_id: a.id }, (from) =>
        withSeries({ drive_series_id: b.id }, async (into) => {
          for (const there of [false, true]) {
            const e = await event({ starts_at: hoursFromNow(-1) }, null);
            await change(e.id, { format_id: from });
            expect((await choose(USERS.oc, { event_id: e.id, series_id: from })).ok).toBe(true);
            await ask(e.id);
            expect((await wsRow(e.id))!.asked_for).toBe(true);
            if (there) {
              // It was made, only the answer was lost.
              await sync(e.id);
              const f = (await wsRow(e.id))!.folder_id!;
              await admin.from("event_workspaces").update({ folder_id: null, folder_url: null, folder_path: null, parent_id: null, reserved_id: f, asked_for: true }).eq("event_id", e.id);
            }
            await change(e.id, { starts_at: "2097-02-10T18:00:00Z" });
            if (how === "a merge") expect((await (await as(USERS.events)).rpc("merge_formats", { from_format: from, into_format: into })).error).toBeNull();
            else await change(e.id, { format_id: into });
            expect(await wsRow(e.id)).toMatchObject({ series_id: b.id, asked_for: false });
            // The job of then runs only after the new start.
            await change(e.id, { starts_at: hoursFromNow(-1) });
            const before = ws.folders.size;
            await sync(e.id);
            expect(ws.folders.size).toBe(before);
            if (there) {
              expect(await lies(e.id)).toEqual(at(a, "Hikes"));
              continue;
            }
            expect(await lies(e.id)).toEqual([b.id, null]);
            await ask(e.id);
            await sync(e.id);
            expect(await lies(e.id)).toEqual(at(b, "Day Trips"));
          }
        })
      );
    });

    it("asked for, then given another series: the request was for the place of before", async () => {
      const [e, other] = [await event({ starts_at: hoursFromNow(-1) }), await newSeries("Hikes")];
      await ask(e.id);
      expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
      await sync(e.id);
      expect(await wsRow(e.id)).toMatchObject({ asked_for: false, folder_id: null });
      const none = await event({ starts_at: hoursFromNow(-1) }, null);
      expect((await (await as(USERS.oc)).rpc("request_workspace_sync", { event: none.id })).error?.message).toMatch(/Choose the series first/);
    });
  });

  it("a folder that was asked for and never confirmed: the place of before no longer counts, whether it comes late or never was", async () => {
    const other = await newSeries("Hikes");
    await withSeries({}, async (unbound) => {
      for (const next of [null, unbound])
        for (const late of [true, false]) {
          const e = await event({}, null);
          expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
          const id = await ws.newFolderId();
          expect((await admin.from("event_workspaces").update({ reserved_id: id }).eq("event_id", e.id)).error).toBeNull();
          await change(e.id, { format_id: next });
          expect(await wsRow(e.id)).toMatchObject({ series_id: null, reserved_id: id, folder_id: null });
          const folders = ws.folders.size;
          if (!late) {
            // Never made: nothing is, and the app asks. Then the new choice counts, with the same id.
            expect(await sync(e.id)).toEqual({ stopped: "series" });
            expect([ws.folders.size, (await wsRow(e.id))!.reserved_id]).toEqual([folders, id]);
            expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(series.id) })).ok).toBe(true);
            await sync(e.id);
            expect([(await wsRow(e.id))!.folder_id, await lies(e.id)]).toEqual([id, at(series)]);
          } else {
            // Made after all: it is found and stays where it is.
            const parent = await ws.ensureFolder(["Hikes", other.name]);
            await admin.from("drive_containers").upsert({ root_id: ws.root, path: `series:${other.id}`, folder_id: parent.id }, { onConflict: "root_id,path" });
            await ws.createFolder({ id, name: "2096 WiSe - late", parentId: parent.id, stamp: { eventId: e.id, kind: "workspace" } });
            await sync(e.id);
            expect([(await wsRow(e.id))!.folder_id, await lies(e.id)]).toEqual([id, at(other, "Hikes")]);
          }
        }
    });
  });

  it("changed between the reservation and the folder: none is made in the place of before", async () => {
    const other = await newSeries("Hikes");
    const e = await event();
    const real = ws.newFolderId.bind(ws);
    const made = vi.spyOn(ws, "createFolder");
    const spy = vi.spyOn(ws, "newFolderId").mockImplementationOnce(async () => {
      await admin.from("event_workspaces").update({ series_id: other.id }).eq("event_id", e.id);
      return real();
    });
    try {
      await expect(sync(e.id)).rejects.toThrow(/series was changed/);
      expect(made.mock.calls.filter(([f]) => f.stamp?.eventId === e.id)).toEqual([]);
    } finally {
      spy.mockRestore();
      made.mockRestore();
    }
    await sync(e.id);
    expect(await lies(e.id)).toEqual(at(other, "Hikes"));
  });

  it("a folder in a place the app does not know: no old target is relied on; the look at Drive says where it is", async () => {
    const other = await newSeries("Hikes");
    const e = await event();
    await sync(e.id);
    expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
    const { folder_id, parent_id } = (await wsRow(e.id))!;
    expect((await admin.from("event_workspaces").update({ parent_id: null }).eq("event_id", e.id)).error).toBeNull();
    await change(e.id, { format_id: null });
    expect(await wsRow(e.id)).toMatchObject({ series_id: null, folder_id });
    await sync(e.id);
    expect([await lies(e.id), (await wsRow(e.id))!.parent_id]).toEqual([at(series), parent_id]);
  });

  it("happened once, then a series without a place: the place of its own no longer counts while there is no folder", async () => {
    await withSeries({}, async (unbound) => {
      const [bare, made] = [await event({}, null), await event({}, null)];
      for (const e of [bare, made]) {
        expect((await choose(USERS.oc, { event_id: e.id, category: "Local Events", name: `Own ${e.id.slice(0, 8)}x`, once: true })).ok).toBe(true);
        seriesIds.push((await wsRow(e.id))!.series_id!);
      }
      await sync(made.id);
      const before = await lies(made.id);
      for (const e of [bare, made]) await change(e.id, { format_id: unbound });
      expect(await wsRow(bare.id)).toMatchObject({ series_id: null });
      expect(await sync(bare.id)).toEqual({ stopped: "series" });
      await sync(made.id);
      expect(await lies(made.id)).toEqual(before);
    });
  });

  it("another series after it has started or was cancelled: without a folder the old place is gone, no job; with one it stays", async () => {
    const other = await newSeries("Hikes");
    for (const late of [{ starts_at: hoursFromNow(-1) }, { status: "completed" }, { status: "cancelled" }]) {
      const [bare, made] = [await event(), await event()];
      await sync(made.id);
      for (const e of [bare, made]) await change(e.id, late);
      const before = [await jobsOf(bare.id), await jobsOf(made.id)];
      for (const e of [bare, made]) await change(e.id, { format_id: await seriesAt(other.id) });
      expect([(await wsRow(bare.id))!.series_id, await lies(made.id)]).toEqual([null, at(series)]);
      expect([await jobsOf(bare.id), await jobsOf(made.id)]).toEqual(before);
    }
  });

  it("two events, one place that nobody has, at the same moment: one gets it", async () => {
    for (const more of [{ once: true }, {}]) {
      const free = await newSeries("Hikes");
      const [a, b] = [await event({}, null), await event({}, null)];
      const oc = await as(USERS.oc);
      const both = await Promise.all([a, b].map((e) => oc.rpc("choose_event_series", { event: e.id, new_category: "Hikes", new_name: free.name, once: true })));
      expect(both.filter((r) => !r.error)).toHaveLength(1);
      expect(both.find((r) => r.error)!.error!.message).toMatch(/Another event that happens once/);
      const has = (await admin.from("event_workspaces").select("event_id").eq("series_id", free.id)).data!;
      expect(has).toHaveLength(1);
      // As a new series of that name by the other one: the same answer.
      const rest = [a, b].find((e) => e.id !== has[0]!.event_id)!;
      expect((await choose(USERS.helper, { event_id: rest.id, category: "Hikes", name: free.name, ...more })).ok).toBe(false);
    }
  });

  it("a helper says it the first time, for this event alone; to change it is the OC's and the Events team's", async () => {
    const [other, third] = [await newSeries("Hikes"), await newSeries("Hikes")];
    const no = async (who: (typeof USERS)[keyof typeof USERS], id: string, input: Omit<Choice, "event_id">, why: RegExp) => expect(await choose(who, { event_id: id, ...input })).toMatchObject({ ok: false, message: expect.stringMatching(why) });
    await withSeries({}, (unbound) =>
      withSeries({ drive_series_id: third.id, active: false }, async (hidden) => {
        const e = await event({}, null);
        await no(USERS.helper, e.id, { series_id: unbound, category: "Hikes" }, /concerns other events/);
        await no(USERS.helper, e.id, { series_id: hidden }, /concerns other events/);
        await no(USERS.member, e.id, { series_id: await seriesAt(other.id) }, /./);
        expect((await wsRow(e.id))?.series_id ?? null).toBeNull();
        expect((await admin.from("event_formats").select("drive_series_id").eq("id", unbound).single()).data!.drive_series_id).toBeNull();
        expect((await choose(USERS.helper, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(true);
        await sync(e.id);
        for (const input of [{ series_id: await seriesAt(series.id) }, { category: "Day Trips", name: `New ${crypto.randomUUID().slice(0, 6)}x` }, { category: "Day Trips", name: `Once ${crypto.randomUUID().slice(0, 6)}x`, once: true }]) await no(USERS.helper, e.id, input, /Only the event's OC or the Events team changes/);
        expect(await lies(e.id)).toEqual(at(other, "Hikes"));
        // Said in planning, still without a place: that is not a helper's to change either.
        const planned = await event({}, null);
        await change(planned.id, { format_id: unbound });
        await no(USERS.helper, planned.id, { series_id: await seriesAt(other.id) }, /Only the event's OC or the Events team changes/);
        expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(series.id) })).ok).toBe(true);
        await sync(e.id);
        expect(await lies(e.id)).toEqual(at(series));
      })
    );
  });

  it("once and a series are not said together; two events that happen once share no folder; the same choice again queues nothing new", async () => {
    const [e, twin] = [await event({}, null), await event({}, null)];
    const oc = await as(USERS.oc);
    expect((await oc.rpc("choose_event_series", { event: e.id, series: await seriesAt(series.id), once: true, new_category: "Hikes", new_name: "x" })).error?.message).toMatch(/Either a run of a series/);
    expect((await wsRow(e.id))?.series_id ?? null).toBeNull();
    const name = `Jubilee 2097-02-10 ${crypto.randomUUID().slice(0, 6)}x`;
    const once = { category: "Local Events", name, once: true };
    expect((await choose(USERS.oc, { event_id: e.id, ...once })).ok).toBe(true);
    seriesIds.push((await wsRow(e.id))!.series_id!);
    expect(await choose(USERS.oc, { event_id: twin.id, ...once })).toMatchObject({ ok: false, message: expect.stringMatching(/Another event that happens once has this name/) });
    await sync(e.id);
    const [folders, jobs] = [ws.folders.size, await jobsOf(e.id)];
    for (let i = 0; i < 3; i++) expect((await choose(USERS.oc, { event_id: e.id, ...once })).ok).toBe(true);
    await sync(e.id);
    expect(ws.folders.size).toBe(folders);
    expect((await jobsOf(e.id)) - jobs).toBeLessThanOrEqual(2);
  });

  it("one series that covers Berlin and Hamburg: no run is placed by that; the event's own name decides what is suggested, else somebody picks", async () => {
    const tag = crypto.randomUUID().slice(0, 6);
    const [berlin, hamburg] = [await newSeries("Weekend Trips"), await newSeries("Weekend Trips")];
    await withSeries({ type: "weekend_trip" }, (wide) =>
      withSeries({ name: `Berlin ${tag}x`, drive_series_id: berlin.id }, (b) =>
        withSeries({ name: `Hamburg ${tag}x`, drive_series_id: hamburg.id }, async (h) => {
          const trip = async (title: string, of: string | null) => {
            const e = await event({ title, type: "weekend_trip", starts_at: "2097-02-12T08:00:00Z", ends_at: "2097-02-14T18:00:00Z" }, of);
            await change(e.id, { format_id: wide });
            return e;
          };
          for (const [title, of] of [["Berlin before", berlin.id], ["Hamburg before", hamburg.id]] as const) {
            const e = await event({ title, type: "weekend_trip" }, of);
            await sync(e.id);
            await change(e.id, { format_id: wide });
            expect((await wsRow(e.id))!.series_id).toBe(of);
          }
          const folders = ws.folders.size;
          for (const [title, suggested] of [[`Hamburg ${tag}x`, h], [`Berlin ${tag}x`, b], [`Vienna ${tag}x`, null]] as const) {
            const e = await trip(title, null);
            expect(await sync(e.id)).toEqual({ stopped: "series" });
            const c = await choice(e.id);
            expect([c.suggestedId, c.unsure, c.category]).toEqual([suggested, !suggested, "Weekend Trips"]);
          }
          expect(ws.folders.size).toBe(folders);
        })
      )
    );
  });

  it("chosen while the event is still being planned: noted, and used once it is confirmed", async () => {
    const e = await event({ status: "scheduled" }, null);
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(series.id) });
    expect((await admin.from("jobs").select("id").eq("idempotency_key", `drive.workspace_sync:${e.id}`)).data).toEqual([]);
    expect(await sync(e.id)).toEqual({ skipped: "event not running" });
    await change(e.id, { status: "confirmed" });
    await sync(e.id);
    expect((await wsRow(e.id))!.folder_path).toContain(series.name);
  });

  it("real Drive: a category is known by the id it was set up with, never made or taken by its name", async () => {
    const real = { ...deps, google: { ...deps.google, mode: "real" as const } };
    await admin.from("drive_containers").insert({ root_id: photos.root, path: "Public Events", folder_id: (await photos.ensureFolder(["Public Events"])).id });
    const e = await event();
    const named = await ws.ensureFolder(["Local Events"]);
    await expect(sync(e.id, real)).rejects.toThrow(/"Local Events" is not set up/);
    expect(ws.folders.size).toBe(1);
    const right = { parent: ws.root, name: "Local Events (2097)" };
    ws.folders.set("reviewed", right);
    await admin.from("drive_containers").insert({ root_id: ws.root, path: "Local Events", folder_id: "reviewed" });
    await sync(e.id, real);
    expect(pathOf(ws, (await wsRow(e.id))!.folder_id!)).toContain(`Local Events (2097)/${series.name}/`);
    expect([...ws.folders.values()].some((f) => f.parent === named.id)).toBe(false);
  });

  it("a folder of the series' name that the app did not make: IT says whether it is the one, for all its events", async () => {
    const [a, b] = [await event(), await event()];
    const theirs = await ws.ensureFolder(["Local Events", series.name]);
    ws.addFile(theirs.id, "guide.pdf");
    for (const e of [a, b]) expect(await sync(e.id)).toEqual({ stopped: "series_folder" });
    expect(await wsRow(a.id)).toMatchObject({ folder_id: null, candidate_id: theirs.id });
    expect((await (await as(USERS.oc)).rpc("folder_candidate", { event: a.id, folder_kind: "workspace" })).data).toBeNull();
    expect((await (await as(USERS.admin)).rpc("folder_candidate", { event: a.id, folder_kind: "workspace" })).data).toBe(theirs.url);
    expect(await P.chooseSeriesFolder(await actionContext(USERS.oc), { event_id: a.id })).toMatchObject({ ok: false, error: "forbidden" });
    expect((await (await as(USERS.oc)).rpc("choose_series_folder", { event: a.id })).error?.code).toBe("42501");
    expect((await (await as(USERS.events)).rpc("choose_series_folder", { event: a.id })).error?.code).toBe("42501");
    expect((await P.chooseSeriesFolder(await actionContext(USERS.admin), { event_id: a.id })).ok).toBe(true);
    for (const e of [a, b]) await sync(e.id);
    for (const e of [a, b]) expect(ws.folders.get((await wsRow(e.id))!.folder_id!)!.parent).toBe(theirs.id);
    expect(ws.files.get(theirs.id)).toEqual(["guide.pdf"]);
    // It is that series' only, and no event can have it.
    expect((await admin.from("drive_series").insert({ category: "Hikes", name: crypto.randomUUID(), folder_choice: theirs.id })).error?.code).toBe("23505");
    const c = await event();
    await admin.from("event_workspaces").update({ folder_id: theirs.id }).eq("event_id", c.id);
    expect(await sync(c.id)).toEqual({ stopped: "conflict" });
    expect(ws.folders.get(theirs.id)!.stamp).toBeUndefined();
  });

  it("another series chosen: the same folder moves, with what is in it; moved in Drive by hand, the app follows", async () => {
    const e = await event({ title: "Sorted" });
    await sync(e.id);
    const w = (await wsRow(e.id))!.folder_id!;
    ws.addFile(w, "plan.pdf");
    const other = await newSeries("Day Trips");
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) });
    await sync(e.id);
    expect(pathOf(ws, w)).toBe(`Day Trips/${other.name}/2096 WiSe - 2097-02-10 Sorted`);
    expect(ws.files.get(w)).toEqual(["plan.pdf"]);
    // Back, by hand.
    ws.folders.get(w)!.parent = [...ws.folders].find(([, f]) => f.name === series.name)![0];
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: w, series_id: series.id, drive_problem: null, folder_path: `Local Events/${series.name}/2096 WiSe - 2097-02-10 Sorted` });
    // Cancelled: no new choice, the folder stays.
    await change(e.id, { status: "cancelled" });
    expect((await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) })).ok).toBe(false);
    await sync(e.id);
    expect(pathOf(ws, w)).toContain(series.name);
  });

  it("a whole series moved under another category, readers unchanged: stopped before any change, with either choice", async () => {
    const [e, fresh] = [await event({ title: "In a moved series" }), await event()];
    await sync(e.id);
    await sync((await event({}, (await newSeries("Hikes")).id)).id);
    const home = [...ws.folders].find(([, f]) => f.name === series.name)!;
    home[1].parent = [...ws.folders].find(([, f]) => f.name === "Hikes")![0];
    const state = () => JSON.stringify([[...ws.folders], [...ws.docs], [...ws.shortcuts]]);
    const before = state();
    for (const step of [{}, { title: "New title" }]) {
      if (Object.keys(step).length) await change(e.id, step);
      for (const x of [e, fresh]) await expect(sync(x.id)).rejects.toThrow(/was moved/);
    }
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt((await newSeries("Day Trips")).id) });
    await expect(sync(e.id)).rejects.toThrow(/was moved/);
    expect(state()).toBe(before);
    home[1].parent = [...ws.folders].find(([, f]) => f.name === "Local Events")![0];
    await sync(e.id);
    expect(pathOf(ws, (await wsRow(e.id))!.folder_id!)).toMatch(/^Day Trips\/.* New title$/);
  });

  it("a workspace of before, its semester folder known as parent: choosing a series does not move it, nor does a new date", async () => {
    const e = await event({ title: "Legacy" }, null);
    const old = await ws.ensureFolder(["WiSe_96-97", "2097-02-10 Legacy"]);
    const parent = ws.folders.get(old.id)!.parent;
    await admin.from("event_workspaces").insert({ event_id: e.id, folder_id: old.id, folder_url: old.url, folder_path: "WiSe_96-97/2097-02-10 Legacy", parent_id: parent });
    await sync(e.id);
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(series.id) });
    const check = async (name: string) => {
      await sync(e.id);
      expect(pathOf(ws, old.id)).toBe(`WiSe_96-97/${name}`);
      expect(await wsRow(e.id)).toMatchObject({ folder_id: old.id, series_id: series.id, folder_path: `WiSe_96-97/${name}`, drive_problem: null });
    };
    await check("2097-02-10 Legacy");
    await change(e.id, { starts_at: "2097-05-10T18:00:00Z" });
    await check("2097-05-10 Legacy");
    expect(eventFolders(ws)).toHaveLength(1);
    // Moved into the series in Drive: from then on it belongs there.
    await sync((await event()).id);
    ws.folders.get(old.id)!.parent = [...ws.folders].find(([, f]) => f.name === series.name)![0];
    await sync(e.id);
    expect((await wsRow(e.id))!.folder_path).toBe(`Local Events/${series.name}/2097-05-10 Legacy`);
    await change(e.id, { title: "Legacy 2" });
    await sync(e.id);
    expect(ws.folders.get(old.id)!.name).toBe("2097 SoSe - 2097-05-10 Legacy 2");
  });

  it("renamed by hand: the app says what it is called, and leaves it until the event changes; a series chosen meanwhile moves it as it is", async () => {
    const e = await event({ title: "Named" });
    await sync(e.id);
    const w = (await wsRow(e.id))!.folder_id!;
    const album = (await photoRow(e.id))!.folder_id!;
    ws.folders.get(w)!.name = photos.folders.get(album)!.name = "Our / own name";
    const other = await newSeries("Hikes");
    const path = async () => [(await wsRow(e.id))!.folder_path, (await photoRow(e.id))!.folder_path];
    for (let i = 0; i < 2; i++) {
      await sync(e.id);
      expect(await path()).toEqual([`Local Events/${series.name}/Our - own name`, "Public Events/2096 WiSe/Our - own name"]);
      expect(ws.folders.get(w)!.name).toBe("Our / own name");
    }
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) });
    await sync(e.id);
    expect(pathOf(ws, w)).toBe(`Hikes/${other.name}/Our / own name`);
    expect((await path())[0]).toBe(`Hikes/${other.name}/Our - own name`);
    await change(e.id, { starts_at: "2097-02-11T18:00:00Z" });
    await sync(e.id);
    expect(await path()).toEqual([`Hikes/${other.name}/2096 WiSe - 2097-02-11 Named`, "Public Events/2096 WiSe/2097-02-11 Named (Hike)"]);
    expect([ws.folders.get(w)!.name, photos.folders.get(album)!.name]).toEqual(["2096 WiSe - 2097-02-11 Named", "2097-02-11 Named (Hike)"]);
  });

  it("an id is reserved, nothing made yet, and an organiser makes the folder by hand: stopped; what the app made itself is found by its id", async () => {
    await sync((await event()).id);
    const e = await event({ title: "Gap" });
    const create = ws.createFolder.bind(ws);
    ws.createFolder = async () => {
      throw new DriveBusyError("503");
    };
    await expect(sync(e.id)).rejects.toThrow(/503/);
    ws.createFolder = create;
    const reserved = (await wsRow(e.id))!.reserved_id!;
    expect(reserved).toBeTruthy();
    const home = [...ws.folders].find(([, f]) => f.name === series.name)![0];
    const theirs = await ws.ensureChild(home, "2096 WiSe - 2097-02-10 Gap by hand");
    expect(await sync(e.id)).toEqual({ stopped: "namesake" });
    expect(ws.folders.has(reserved)).toBe(false);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: null, candidate_id: theirs.id });
    expect(ws.folders.get(theirs.id)!.stamp).toBeUndefined();

    // Made, only the answer got lost: the app's own, whatever lies next to it by then – and the title may have changed.
    const f = await event({ title: "Made", starts_at: "2097-03-10T18:00:00Z" });
    ws.loseNextAnswer = true;
    await expect(sync(f.id)).rejects.toThrow(/answer got lost/);
    const made = (await wsRow(f.id))!.reserved_id!;
    await ws.ensureChild(home, "2096 WiSe - 2097-03-10 Made by hand");
    await change(f.id, { title: "Made anew" });
    await sync(f.id);
    expect(await wsRow(f.id)).toMatchObject({ folder_id: made, drive_problem: null });
    expect(ws.folders.get(made)!.name).toBe("2096 WiSe - 2097-03-10 Made anew");
  });

  it.each([["public", "Public Events"], ["members", "Internal Events"]] as const)("%s photos: a semester under another name is never doubled nor guessed; set by its id it is used", async (audience, area) => {
    const names = ["WiSe_96-97", "Wise_96"];
    const top = await photos.ensureFolder([area]);
    const first = await photos.ensureChild(top.id, names[0]!);
    const e = await event({ title: "Winter" });
    if (audience === "members") await change(e.id, { audience });
    const count = () => photos.folders.size;
    await expect(run("drive.ensure_folder", e.id)).rejects.toThrow(/a folder that may be .*WiSe_96-97/);
    await photos.ensureChild(top.id, names[1]!);
    await expect(run("drive.ensure_folder", e.id)).rejects.toThrow(/2 folders that may be/);
    expect(count()).toBe(3);
    await admin.from("drive_containers").upsert({ root_id: photos.root, path: `${area}/2096 WiSe`, folder_id: first.id }, { onConflict: "root_id,path" });
    await run("drive.ensure_folder", e.id);
    expect(pathOf(photos, (await photoRow(e.id))!.folder_id!)).toBe(`${area}/WiSe_96-97/2097-02-10 Winter`);
    expect(count()).toBe(4);
  });

  it("a series chosen: the workspace is queued exactly once, however often it is asked for", async () => {
    const e = await event({}, null);
    const jobs = async () => (await admin.from("jobs").select("kind, status").eq("event_id", e.id).eq("kind", "drive.workspace_sync").eq("status", "pending")).data!;
    await admin.from("jobs").delete().eq("event_id", e.id);
    expect(await sync(e.id)).toEqual({ stopped: "series" });
    const album = (await photoRow(e.id))!.folder_id;
    for (let i = 0; i < 2; i++) await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(series.id) });
    expect(await jobs()).toHaveLength(1);
    await sync(e.id);
    await sync(e.id);
    expect(eventFolders(ws)).toHaveLength(1);
    expect((await photoRow(e.id))!.folder_id).toBe(album);
  });

  it("the move is made, but the app cannot note it: the next look finds everything as it should be", async () => {
    const e = await event({ title: "Interrupted" });
    await sync(e.id);
    const w = (await wsRow(e.id))!.folder_id!;
    const other = await newSeries("Hikes");
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) });
    const patch = ws.patchNode.bind(ws);
    ws.patchNode = async (...a) => {
      await patch(...a);
      throw new Error("the answer got lost");
    };
    await expect(sync(e.id)).rejects.toThrow(/got lost/);
    ws.patchNode = patch;
    await sync(e.id);
    expect(pathOf(ws, w)).toBe(`Hikes/${other.name}/2096 WiSe - 2097-02-10 Interrupted`);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: w, series_id: other.id, sync_error: null });
    expect(eventFolders(ws)).toHaveLength(1);
  });

  it("the making is interrupted, then another series is chosen: the folder that was made goes there", async () => {
    const e = await event({ title: "Changed mind" });
    await sync((await event()).id);
    ws.loseNextAnswer = true;
    await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
    const other = await newSeries("Hikes");
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) });
    await sync(e.id);
    expect(pathOf(ws, (await wsRow(e.id))!.folder_id!)).toBe(`Hikes/${other.name}/2096 WiSe - 2097-02-10 Changed mind`);
    expect(eventFolders(ws)).toHaveLength(2);
  });

  it("chosen while a job looks at the folder: the choice stands", async () => {
    const e = await event();
    await sync(e.id);
    const other = await newSeries("Hikes");
    const patch = ws.getNode.bind(ws);
    ws.getNode = async (id) => {
      ws.getNode = patch;
      await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(other.id) });
      return patch(id);
    };
    await expect(sync(e.id)).rejects.toThrow(/changed while the app looked/);
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ series_id: other.id, sync_error: null });
  });

  it("a workspace in an old semester folder is not moved by the app, renamed as it was named; once somebody moves it into a series it belongs there", async () => {
    const e = await event({ title: "From before" }, null);
    const old = await ws.ensureFolder(["2096 WiSe", "2097-02-10 From before"]);
    await admin.from("event_workspaces").insert({ event_id: e.id, folder_id: old.id, folder_url: old.url, folder_path: "2096 WiSe/2097-02-10 From before" });
    await change(e.id, { title: "Renamed", starts_at: "2097-04-02T10:00:00Z" });
    await sync(e.id);
    expect(pathOf(ws, old.id)).toBe("2096 WiSe/2097-04-02 Renamed");
    // Not even when a series is chosen: old folders are moved in one go, by whoever does that.
    await choose(USERS.oc, { event_id: e.id, series_id: await seriesAt(series.id) });
    await sync(e.id);
    expect(pathOf(ws, old.id)).toBe("2096 WiSe/2097-04-02 Renamed");
    expect([...ws.folders.values()].some((f) => f.name === "Local Events" || f.name === "2097 SoSe")).toBe(false);
    const home = await ws.ensureFolder(["Hikes", "Alps"]);
    const alps = await newSeries("Hikes", { folder_choice: home.id });
    Object.assign(ws.folders.get(old.id)!, { parent: home.id, name: "2097 SoSe - 2097-04-02 Renamed" });
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: old.id, parent_id: home.id, series_id: alps.id, drive_problem: null });
    await change(e.id, { title: "Again" });
    await sync(e.id);
    expect(pathOf(ws, old.id)).toBe("Hikes/Alps/2097 SoSe - 2097-04-02 Again");
  });

  it("two series of one name in two categories, two runs in one semester: each its own folder", async () => {
    const twin = await newSeries("Hikes", { name: series.name });
    const [a, b, c] = [await event({ title: "Run" }), await event({ title: "Run", starts_at: "2097-02-17T18:00:00Z" }), await event({ title: "Run" }, twin.id)];
    for (const e of [a, b, c]) await sync(e.id);
    const paths = await Promise.all([a, b, c].map(async (e) => pathOf(ws, (await wsRow(e.id))!.folder_id!)));
    expect(paths).toEqual([`Local Events/${series.name}/2096 WiSe - 2097-02-10 Run`, `Local Events/${series.name}/2096 WiSe - 2097-02-17 Run`, `Hikes/${series.name}/2096 WiSe - 2097-02-10 Run`]);
  });
});

describe("somebody touched the folder in Drive", () => {
  it("in the bin: stops, comes back by itself when restored, or a new one on request", async () => {
    const e = await event();
    await sync(e.id);
    const w = (await wsRow(e.id))!.folder_id!;
    ws.folders.get(w)!.trashed = true;
    expect(await sync(e.id)).toEqual({ stopped: "trashed" });
    expect(eventFolders(ws)).toHaveLength(1);
    ws.folders.get(w)!.trashed = false;
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ folder_id: w, drive_problem: null });

    // The photo folder: the count stays, the workspace says that the link is missing.
    const p = (await photoRow(e.id))!.folder_id!;
    photos.folders.get(p)!.trashed = true;
    expect(await run("drive.count_photos", e.id)).toEqual({ stopped: "trashed" });
    await sync(e.id);
    expect((await wsRow(e.id))!.photos_error).toMatch(/bin/);
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: e.id, kind: "photos", choice: "new" })).ok).toBe(true);
    await run("drive.ensure_folder", e.id);
    const again = (await photoRow(e.id))!;
    expect(again.folder_id).not.toBe(p);
    expect(again.replaced_ids).toEqual([p]);
    await sync(e.id);
    expect((await wsRow(e.id))!.photos_error).toBeNull();
    expect([...ws.shortcuts.values()].filter((s) => !s.trashed).map((s) => s.target)).toEqual([again.folder_id]);
  });

  it("gone for good: stops; an unreachable drive is an error, not a missing folder", async () => {
    const e = await event();
    await sync(e.id);
    ws.folders.delete((await wsRow(e.id))!.folder_id!);
    expect(await sync(e.id)).toEqual({ stopped: "missing" });
    const gone = new MemoryDriveClient(ws.root);
    gone.getNode = async () => null;
    await expect(sync(e.id, { ...deps, google: { ...deps.google, workspaces: gone } })).rejects.toThrow(/cannot be reached/);
    const refused = new MemoryDriveClient(ws.root);
    refused.getNode = async () => {
      throw new DriveAccessError("403");
    };
    expect(await sync(e.id, { ...deps, google: { ...deps.google, workspaces: refused } })).toEqual({ stopped: "no_access" });
  });

  it("moved outside the drive's managed part: stops; moved inside it: stays where it was put", async () => {
    const e = await event({ title: "By hand" });
    await sync(e.id);
    const w = (await wsRow(e.id))!.folder_id!;
    ws.folders.get(w)!.parent = "somewhere-else";
    expect(await sync(e.id)).toEqual({ stopped: "moved_out" });
    const network = await ws.ensureFolder(["Network Events"]);
    ws.folders.get(w)!.parent = network.id;
    await sync(e.id);
    await change(e.id, { starts_at: "2097-04-02T10:00:00Z" });
    await sync(e.id);
    expect(pathOf(ws, w)).toBe("Network Events/2097 SoSe - 2097-04-02 By hand");
    expect((await wsRow(e.id))!.drive_problem).toBeNull();
  });

  it("the team's own \"Event info\" and \"Photos\" are left alone; the app's missing Doc is made again", async () => {
    const e = await event();
    await sync(e.id);
    const row = (await wsRow(e.id))!;
    ws.docs.set("team-doc", { folder: row.folder_id!, name: "Event info", html: "ours" });
    ws.shortcuts.set("team-link", { folder: row.folder_id!, name: "Photos", target: "elsewhere" });
    ws.docs.get(row.info_doc_id!)!.trashed = true;
    await sync(e.id);
    expect(ws.docs.get("team-doc")).toMatchObject({ html: "ours" });
    expect(ws.shortcuts.get("team-link")!.trashed).toBeUndefined();
    const after = (await wsRow(e.id))!;
    expect(after.info_doc_id).not.toBe(row.info_doc_id);
    const files = after.files as Array<{ id: string; app: boolean }>;
    expect(files.filter((f) => !f.app).map((f) => f.id).sort()).toEqual([row.plan_doc_id, "team-doc", "team-link"].sort());
  });

  it("a new photo folder reaches the workspace by itself: the jobs as they are queued, no sync by hand", async () => {
    const e = await event();
    const runQueue = async () => {
      for (let i = 0; i < 5; i++) {
        const { data } = await admin.from("jobs").select("id, kind, payload").eq("event_id", e.id).eq("status", "pending").like("kind", "drive.%").order("id");
        if (!data?.length) return;
        for (const j of data) {
          await admin.from("jobs").update({ status: "done" }).eq("id", j.id);
          await HANDLERS[j.kind]!(j as never, deps);
        }
      }
      throw new Error("The jobs keep queueing each other");
    };
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.rpc("enqueue_job", { job_kind: "drive.workspace_sync", job_payload: { event_id: e.id }, key: `drive.workspace_sync:${e.id}`, job_event: e.id, coalescing: true });
    await runQueue();
    const old = (await photoRow(e.id))!.folder_id!;
    const targets = () => [...ws.shortcuts.values()].filter((x) => !x.trashed && x.folder).map((x) => x.target);
    expect(targets()).toEqual([old]);
    photos.folders.get(old)!.trashed = true;
    // Only the count notices; the user decides before any workspace job ran.
    await run("drive.count_photos", e.id);
    await admin.from("jobs").delete().eq("event_id", e.id);
    expect((await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: e.id, kind: "photos", choice: "new" })).ok).toBe(true);
    await runQueue();
    const now = (await photoRow(e.id))!.folder_id!;
    expect(now).not.toBe(old);
    expect(targets()).toEqual([now]);
    expect(await info(e.id)).toContain(now);
    expect(await info(e.id)).not.toContain(old);
    expect(await wsRow(e.id)).toMatchObject({ photos_folder_id: now, photos_error: null });
  });

  it("public to members only and back, with an album shared with guests: no way to it anywhere, then everywhere again", async () => {
    // Published and past, so that "Get inspired" has it; in a semester the app looks after.
    const e = await event({ title: "Guest album", starts_at: hoursFromNow(-3) });
    await admin.from("descriptions").upsert({ event_id: e.id, published_at: hoursFromNow(-5), approved_fields: { title: "Guest album" } }, { onConflict: "event_id" });
    await admin.from("events").update({ chat_space_name: "spaces/GUESTS" }).eq("id", e.id);
    await ask(e.id);
    await sync(e.id);
    const { folder_id: p, folder_url: url } = (await photoRow(e.id))!;
    const shortcut = (await wsRow(e.id))!.photos_shortcut_id!;
    // The team made one of its own, too.
    ws.shortcuts.set(`team-${e.id}`, { folder: (await wsRow(e.id))!.folder_id!, name: "Our photos", target: p! });
    photos.folders.get(p!)!.shared = ["guest:reader"];
    const status = () => run("chat.status_card", e.id);
    const everywhere = async () => {
      const files = (await wsRow(e.id))!.files as Array<{ url: string }>;
      const { data: ideas } = await (await as(USERS.member)).rpc("inspiration_events");
      const { data: posted } = await admin.from("event_chat_status").select("message_name").eq("event_id", e.id).single();
      return {
        list: files.filter((f) => f.url === url).length,
        info: (await info(e.id)).includes(p!),
        ideas: ideas!.find((x) => x.event_id === e.id)!.photo_folder_url,
        chat: JSON.stringify((await admin.from("fake_chat_messages").select("text, card").eq("name", posted!.message_name!).single()).data).includes(url!),
      };
    };
    const queued = async (kind: string) => (await admin.from("jobs").select("id").eq("event_id", e.id).eq("kind", kind).eq("status", "pending")).data!.length;
    const quiet = () => admin.from("jobs").delete().eq("event_id", e.id);
    // A public event's album may be shared.
    expect(await run("drive.count_photos", e.id)).toMatchObject({ photos: 0 });
    await sync(e.id);
    await status();
    expect(await everywhere()).toEqual({ list: 2, info: true, ideas: url, chat: true });

    await change(e.id, { audience: "members" });
    await quiet();
    expect(await run("drive.count_photos", e.id)).toEqual({ stopped: "guests" });
    // Gone from the list before any export; the message in Chat is asked for by the reason alone.
    expect((await everywhere()).list).toBe(0);
    expect(await queued("chat.status_card")).toBe(1);
    expect(await queued("drive.workspace_sync")).toBe(1);
    await sync(e.id);
    expect(await status()).toMatchObject({ status: "updated" });
    expect(await everywhere()).toEqual({ list: 0, info: false, ideas: null, chat: false });
    expect((await wsRow(e.id))!.photos_error).toMatch(/members only/);
    // Both shortcuts are still there in Drive.
    expect([shortcut, `team-${e.id}`].map((id) => !ws.shortcuts.get(id)!.trashed)).toEqual([true, true]);
    await expect(run("chat.photo_reminder", e.id, { kind: "upload" })).rejects.toThrow(/members only/);

    // The sharing is undone.
    photos.folders.get(p!)!.shared = [];
    await quiet();
    expect(await run("drive.count_photos", e.id)).toMatchObject({ photos: 0 });
    expect(await queued("chat.status_card")).toBe(1);
    expect(await queued("drive.workspace_sync")).toBe(1);
    await sync(e.id);
    await status();
    expect(await everywhere()).toEqual({ list: 2, info: true, ideas: url, chat: true });
    expect((await wsRow(e.id))!.photos_shortcut_id).toBe(shortcut);
    expect((await photoRow(e.id))!.folder_path).toMatch(/^Internal Events\//);

    // Shared again, and the event is public again: that alone is enough.
    photos.folders.get(p!)!.shared = ["guest:reader"];
    await run("drive.count_photos", e.id);
    expect((await everywhere()).list).toBe(0);
    await change(e.id, { audience: "everyone" });
    await sync(e.id);
    await status();
    expect(await everywhere()).toEqual({ list: 2, info: true, ideas: url, chat: true });
  });

  it("the album stops after a job looked at it and before the job stores the list: no link comes back, from either job", async () => {
    const [from, e] = [await event({ title: "Late one" }), await event({ title: "Late two", starts_at: "2097-03-10T18:00:00Z" })];
    await sync(from.id);
    await sync(e.id);
    ws.addFile((await wsRow(from.id))!.folder_id!, "map.png");
    const url = (await photoRow(e.id))!.folder_url;
    const links = async () => ((await wsRow(e.id))!.files as Array<{ url: string }>).filter((f) => f.url === url).length;
    /** The stop, in the last moment before the list is stored. */
    const late = { ...deps, admin: new Proxy(admin, {
      get: (t, k) => k === "rpc"
        ? async (name: string, args: object) => {
            if (name === "store_workspace_files") await admin.from("event_photo_folders").update({ drive_problem: "guests" }).eq("event_id", e.id);
            return t.rpc(name as never, args as never);
          }
        : Reflect.get(t, k, t),
    }) } as JobDeps;
    for (const [kind, more] of [["drive.workspace_sync", {}], ["drive.workspace_copy", { from_event_id: from.id }]] as const) {
      await admin.from("event_photo_folders").update({ drive_problem: null }).eq("event_id", e.id);
      await sync(e.id);
      expect(await links()).toBe(1);
      await admin.from("jobs").delete().eq("event_id", e.id);
      await run(kind, e.id, more, late);
      expect(await links()).toBe(0);
      expect((await wsRow(e.id))!.files).not.toEqual([]);
      // The info Doc was written before: once more, by itself.
      expect((await admin.from("jobs").select("id").eq("event_id", e.id).eq("kind", "drive.workspace_sync")).data).toHaveLength(1);
    }
    // Until it is over.
    await admin.from("event_photo_folders").update({ drive_problem: null }).eq("event_id", e.id);
    await sync(e.id);
    expect(await links()).toBe(1);
  });

  it("the address of a held album: only the OC and IT, whatever way it is asked for", async () => {
    const e = await event({ title: "Held" });
    await sync(e.id);
    const { folder_id: id, folder_url: url } = (await photoRow(e.id))!;
    const roles = { oc: USERS.oc, events: USERS.events, admin: USERS.admin, helper: USERS.helper, comms: USERS.comms, finance: USERS.finance, member: USERS.member };
    const seen = async (who: keyof typeof roles) => {
      const c = await as(roles[who]);
      const photo = (await c.from("event_photo_folders").select("folder_url, folder_path, drive_problem").eq("event_id", e.id).maybeSingle()).data;
      const w = (await c.from("event_workspaces").select("folder_url, files, photos_error, file_problems").eq("event_id", e.id).maybeSingle()).data;
      return { read: JSON.stringify([photo, w]).includes(id!), row: photo?.folder_url ?? null, asked: (await c.rpc("held_photo_folder", { event: e.id })).data };
    };
    // A normal event stays as it was: the team and the teams read it, nothing is "held".
    for (const who of ["oc", "events", "helper", "comms", "finance"] as const) expect(await seen(who), who).toEqual({ read: true, row: url, asked: null });

    await admin.from("event_photo_folders").update({ drive_problem: "guests" }).eq("event_id", e.id);
    for (const who of ["oc", "admin"] as const) expect(await seen(who), who).toEqual({ read: false, row: null, asked: url });
    for (const who of ["events", "helper", "comms", "finance", "member"] as const) expect(await seen(who), who).toEqual({ read: false, row: null, asked: null });
    // The ids it could be made from are the jobs' alone, at any time.
    for (const who of ["oc", "helper", "comms", "member"] as const) {
      const c = await as(roles[who]);
      for (const column of ["folder_id", "reserved_id", "replaced_ids", "candidate_id", "candidate_url", "*"]) expect((await c.from("event_photo_folders").select(column as "*").eq("event_id", e.id)).error?.code, column).toBe("42501");
      for (const column of ["folder_id", "description_doc_id", "info_doc_id", "photos_folder_id", "photos_shortcut_id", "candidate_id", "candidate_url", "*"]) expect((await c.from("event_workspaces").select(column as "*").eq("event_id", e.id)).error?.code, column).toBe("42501");
      expect((await c.from("event_photo_folders").select("event_id").eq("folder_id", id!)).error?.code).toBe("42501");
    }
    await admin.from("event_photo_folders").update({ drive_problem: null }).eq("event_id", e.id);
    expect(await seen("helper")).toEqual({ read: true, row: url, asked: null });
  });

  it("the address of a folder in dispute: only IT, who decide; no reader of the row gets at it", async () => {
    const [e, other] = [await event({ title: "Dispute" }), await event({ title: "Dispute too" })];
    const roles = { oc: USERS.oc, events: USERS.events, helper: USERS.helper, comms: USERS.comms, finance: USERS.finance, member: USERS.member };
    for (const problem of ["conflict", "namesake"] as const) {
      const [w, p] = [`disputed-ws-${e.id}`, `disputed-ph-${e.id}`];
      const row = (id: string) => ({ event_id: e.id, folder_id: null, folder_url: null, candidate_id: id, candidate_url: `https://drive.google.com/drive/folders/${id}`, drive_problem: problem });
      expect((await admin.from("event_workspaces").upsert(row(w), { onConflict: "event_id" })).error).toBeNull();
      expect((await admin.from("event_photo_folders").upsert(row(p), { onConflict: "event_id" })).error).toBeNull();
      for (const who of ["events", "oc", "helper", "comms", "finance", "member"] as const) {
        const c = await as(roles[who]);
        const rows = [
          (await c.from("event_photo_folders").select("event_id, folder_url, folder_path, count_error, drive_problem").eq("event_id", e.id)).data,
          (await c.from("event_workspaces").select("event_id, folder_url, folder_path, files, sync_error, photos_error, file_problems, drive_problem").eq("event_id", e.id)).data,
        ];
        // They do read the rows, and why the app stopped: only the address is missing.
        if (who !== "member") expect(rows.map((r) => r?.[0]?.drive_problem), who).toEqual([problem, problem]);
        expect(JSON.stringify(rows), who).not.toContain("disputed-");
        for (const table of ["event_photo_folders", "event_workspaces"] as const) for (const column of ["candidate_url", "candidate_id"]) {
          expect((await c.from(table).select(column as "*").eq("event_id", e.id)).error?.code, `${who} ${table}`).toBe("42501");
          expect((await c.from(table).select("event_id").like(column as "event_id", "%disputed%")).error?.code, `${who} ${table}`).toBe("42501");
        }
        for (const kind of ["workspace", "photos"]) expect((await c.rpc("folder_candidate", { event: e.id, folder_kind: kind })).data, who).toBeNull();
        expect((await c.rpc("held_photo_folder", { event: e.id })).data, who).toBeNull();
        expect((await c.rpc("drive_repairs")).data, who).toEqual([]);
      }
      const itUser = await as(USERS.admin);
      expect((await itUser.rpc("folder_candidate", { event: e.id, folder_kind: "workspace" })).data).toContain(w);
      expect((await itUser.rpc("folder_candidate", { event: e.id, folder_kind: "photos" })).data).toContain(p);
      expect((await itUser.rpc("folder_candidate", { event: other.id, folder_kind: "photos" })).data).toBeNull();
      // On their list, to be decided.
      expect((await itUser.rpc("drive_repairs")).data!.find((r) => r.event_id === e.id)).toMatchObject({ photos_problem: problem, photos_url: null, workspace_problem: problem, workspace_url: null });
    }
  });

  it("a workspace that turns out to be another event's: address, Docs and links are out of everybody's sight until that is settled", async () => {
    const e = await event({ title: "Taken over" });
    await sync(e.id);
    const before = (await wsRow(e.id))!;
    const f = ws.folders.get(before.folder_id!)!;
    ws.addFile(before.folder_id!, "plan.pdf");
    await sync(e.id);
    const files = (await wsRow(e.id))!.files as Array<{ id: string }>;
    expect(files.length).toBeGreaterThanOrEqual(4);
    const secret = [before.folder_id!, before.info_doc_id!, before.description_doc_id!, ...files.map((x) => x.id)];
    const roles = { oc: USERS.oc, events: USERS.events, admin: USERS.admin, helper: USERS.helper, comms: USERS.comms, finance: USERS.finance };
    /** Everything the row gives a signed-in reader, and which of the ids are in it. */
    const seen = async (who: keyof typeof roles) => {
      const { data, error } = await (await as(roles[who])).from("event_workspaces").select("event_id, folder_url, folder_path, files, synced_at, sync_error, copied_from, copied_at, created_at, updated_at, drive_problem, photos_error, file_problems, copy_left_out, copy_unclear").eq("event_id", e.id).single();
      expect(error).toBeNull();
      return secret.filter((id) => JSON.stringify(data).includes(id)).length;
    };
    for (const who of Object.keys(roles) as Array<keyof typeof roles>) expect(await seen(who), who).toBeGreaterThan(3);

    const other = await event({ title: "The other" });
    f.stamp = { eventId: other.id, kind: "workspace" };
    expect(await sync(e.id)).toEqual({ stopped: "conflict" });
    // Whoever writes last: a job that listed before, one that failed, and the version before.
    expect((await admin.rpc("store_workspace_files", { event: e.id, folder: before.folder_id!, listed: files as never })).error).toBeNull();
    await admin.from("event_workspaces").update({ sync_error: `Reading ${before.folder_id} failed`, photos_error: `x ${before.folder_id}` }).eq("event_id", e.id);
    await admin.from("event_workspaces").upsert({ event_id: e.id, folder_id: before.folder_id, folder_url: before.folder_url, files: files as never }, { onConflict: "event_id" });
    for (const who of Object.keys(roles) as Array<keyof typeof roles>) {
      expect(await seen(who), who).toBe(0);
      const c = await as(roles[who]);
      for (const column of ["folder_id", "info_doc_id", "description_doc_id"]) expect((await c.from("event_workspaces").select("event_id").eq(column as "event_id", secret[0]!)).error?.code, `${who} ${column}`).toBe("42501");
      expect((await c.rpc("held_workspace_folder", { event: e.id })).data, who).toBe(who === "admin" ? before.folder_url : null);
      expect((await c.rpc("folder_candidate", { event: e.id, folder_kind: "workspace" })).data, who).toBeNull();
      expect(((await c.rpc("drive_repairs")).data ?? []).find((r) => r.event_id === e.id)?.workspace_url ?? null, who).toBe(who === "admin" ? before.folder_url : null);
    }
    // What the jobs need to put it right is still there.
    expect(await wsRow(e.id)).toMatchObject({ folder_id: before.folder_id, info_doc_id: before.info_doc_id });

    f.stamp = { eventId: e.id, kind: "workspace" };
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ drive_problem: null, folder_url: before.folder_url, info_doc_id: before.info_doc_id });
    expect(((await wsRow(e.id))!.files as Array<{ id: string }>).map((x) => x.id).sort()).toEqual(files.map((x) => x.id).sort());
    expect(await seen("helper")).toBeGreaterThan(3);
    expect((await (await as(USERS.admin)).rpc("held_workspace_folder", { event: e.id })).data).toBeNull();
  });

  it("somebody decides while a job looks at the folder: the decision stands, and nothing counts as looked at or belongs to the wrong folder", async () => {
    for (const kind of ["photos", "workspace"] as const) {
      const [client, table, job] = kind === "photos" ? [photos, "event_photo_folders" as const, "drive.count_photos"] : [ws, "event_workspaces" as const, "drive.workspace_sync"];
      const e = await event({ title: `Decided ${kind}`, starts_at: "2097-02-12T18:00:00Z" });
      await sync(e.id);
      const old = (await admin.from(table).select("folder_id").eq("event_id", e.id).single()).data!.folder_id!;
      await admin.from(table).update({ drive_problem: "trashed", ...(table === "event_photo_folders" ? { checked_at: null } : {}) } as never).eq("event_id", e.id);
      const read = client.getNode.bind(client);
      let decided = false;
      client.getNode = async (id) => {
        const n = await read(id);
        if (id === old && !decided) {
          decided = true;
          expect(await P.resolveEventFolder(await actionContext(USERS.oc), { event_id: e.id, kind, choice: "new" })).toMatchObject({ ok: true });
        }
        return n;
      };
      await expect(run(job, e.id)).rejects.toThrow(/changed while the app looked/);
      delete (client as Partial<typeof client>).getNode;
      const row = (await admin.from(table).select("*").eq("event_id", e.id).single()).data!;
      expect(row, kind).toMatchObject({ folder_id: null, folder_url: null, replaced_ids: [old], drive_problem: null });
      if ("checked_at" in row) expect(row.checked_at).toBeNull();
      // The next look makes the new one.
      await run(kind === "photos" ? "drive.ensure_folder" : job, e.id);
      const now = (await admin.from(table).select("*").eq("event_id", e.id).single()).data!;
      expect(now.folder_id).toBeTruthy();
      expect(now.folder_id).not.toBe(old);
      if ("checked_at" in now) expect(now.checked_at).not.toBeNull();
    }
  });

  it("another folder by the time the photos are counted, or the workspace is listed: neither is stored", async () => {
    const e = await event({ title: "Late count" });
    await sync(e.id);
    const count = photos.countFiles.bind(photos);
    photos.countFiles = async (id) => {
      const n = await count(id);
      await admin.from("event_photo_folders").update({ folder_id: `other-${e.id}` }).eq("event_id", e.id);
      return n + 7;
    };
    await run("drive.count_photos", e.id);
    delete (photos as Partial<typeof photos>).countFiles;
    expect((await photoRow(e.id))!.photo_count).not.toBe(7);
    const stale = [{ id: "stale", name: "stale" }];
    await admin.rpc("store_workspace_files", { event: e.id, folder: "not-this-one", listed: stale });
    expect(JSON.stringify((await wsRow(e.id))!.files)).not.toContain("stale");
  });

  it("two events in dispute over an album: the job did not look at Drive, so it does not count as looked at", async () => {
    const e = await event({ title: "Never looked" });
    await admin.from("event_photo_folders").upsert({ event_id: e.id, folder_id: null, candidate_id: `cand-${e.id}`, candidate_url: "x", drive_problem: "conflict", checked_at: null }, { onConflict: "event_id" });
    expect(await run("drive.ensure_folder", e.id)).toEqual({ stopped: "conflict" });
    expect((await photoRow(e.id))!.checked_at).toBeNull();
  });

  it("an album of long ago: looked at once by itself, a members' one every week; what is found is on IT's list", async () => {
    const [old, open] = [await event({ title: "Old internal", starts_at: "2025-02-10T18:00:00Z", status: "completed" }), await event({ title: "Old public", starts_at: "2025-02-11T18:00:00Z", status: "completed" })];
    const [a, b] = [await photos.ensureFolder(["Internal Events", "2024 WiSe", "2025-02-10 Old internal"]), await photos.ensureFolder(["Public Events", "2024 WiSe", "2025-02-11 Old public"])];
    await change(old.id, { audience: "members" });
    // Everybody else's albums are not due.
    const now = new Date().toISOString();
    await admin.from("event_photo_folders").update({ check_asked_at: now }).not("event_id", "is", null);
    await admin.from("event_photo_folders").upsert({ event_id: old.id, folder_id: a.id, folder_url: a.url, folder_path: "Internal Events/2024 WiSe/2025-02-10 Old internal" }, { onConflict: "event_id" });
    await admin.from("event_photo_folders").upsert({ event_id: open.id, folder_id: b.id, folder_url: b.url, folder_path: "Public Events/2024 WiSe/2025-02-11 Old public" }, { onConflict: "event_id" });
    photos.folders.get(a.id)!.shared = ["guest:reader"];
    const asked = async () => {
      await admin.from("jobs").delete().in("event_id", [old.id, open.id]);
      await admin.rpc("schedule_photo_jobs");
      return ((await admin.from("jobs").select("event_id").in("event_id", [old.id, open.id]).eq("kind", "drive.count_photos")).data ?? []).map((j) => (j.event_id === old.id ? "old" : "open")).sort();
    };
    const itUser = await as(USERS.admin);
    const overdue = async () => (await itUser.rpc("album_checks")).data![0]!.overdue;
    const due = await overdue();
    expect(due).toBeGreaterThanOrEqual(1);
    expect(await asked()).toEqual(["old", "open"]);
    // Asked for, not answered: not again before tomorrow.
    expect(await asked()).toEqual([]);
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    await admin.from("event_photo_folders").update({ check_asked_at: days(2) }).in("event_id", [old.id, open.id]);
    expect(await asked()).toEqual(["old", "open"]);

    expect(await run("drive.count_photos", old.id)).toEqual({ stopped: "guests" });
    expect(await run("drive.count_photos", open.id)).toMatchObject({ photos: 0 });
    expect(await overdue()).toBe(due - 1);
    expect((await itUser.rpc("drive_repairs")).data!.find((r) => r.event_id === old.id)).toMatchObject({ photos_problem: "guests", photos_url: a.url });
    expect((await (await as(USERS.oc)).rpc("album_checks")).data).toEqual([{ albums: 0, overdue: 0 }]);
    // Eight days on: the members' one again.
    await admin.from("event_photo_folders").update({ check_asked_at: days(8), checked_at: days(8) }).in("event_id", [old.id, open.id]);
    expect(await asked()).toEqual(["old"]);
    expect(await overdue()).toBe(due);
    // Drive refuses: no answer, so it stays due.
    photos.readers = async () => {
      throw new DriveAccessError("no");
    };
    try {
      await run("drive.count_photos", old.id);
    } finally {
      delete (photos as Partial<typeof photos>).readers;
    }
    expect(await overdue()).toBe(due);
  });

  it("IT sees which events need a hand in Drive, and nobody else does", async () => {
    const [album, stopped, fine, moved] = [await event({ title: "R album" }), await event({ title: "R stopped" }), await event({ title: "R fine" }), await event({ title: "R moved" })];
    for (const e of [album, stopped, fine, moved]) await sync(e.id);
    const list = async (who: (typeof USERS)[keyof typeof USERS]) => ((await (await as(who)).rpc("drive_repairs")).data ?? []).filter((r) => [album, stopped, fine, moved].some((e) => e.id === r.event_id));
    expect(await list(USERS.admin)).toEqual([]);
    await admin.from("event_photo_folders").update({ drive_problem: "guests" }).eq("event_id", album.id);
    // Stopped, and the album it links is held; stopped, and the album is another one now; stopped with the right link: nothing to do.
    await admin.from("event_workspaces").update({ drive_problem: "shared" }).in("event_id", [stopped.id, fine.id, moved.id]);
    await admin.from("event_photo_folders").update({ drive_problem: "trashed" }).eq("event_id", stopped.id);
    await admin.from("event_photo_folders").update({ folder_id: `other-${moved.id}` }).eq("event_id", moved.id);
    const rows = await list(USERS.admin);
    expect(rows.map((r) => r.title).sort()).toEqual(["R album", "R moved", "R stopped"]);
    expect(rows.find((r) => r.event_id === album.id)).toMatchObject({ photos_problem: "guests", photos_url: `https://drive.google.com/drive/folders/${(await photoRow(album.id))!.folder_id}`, workspace_problem: null });
    expect(rows.find((r) => r.event_id === stopped.id)).toMatchObject({ photos_problem: "trashed", workspace_problem: "shared" });
    for (const who of [USERS.events, USERS.oc, USERS.helper, USERS.comms, USERS.member]) expect(await list(who)).toEqual([]);
    // Listing changes nothing in Drive.
    expect(ws.shortcuts.get((await wsRow(stopped.id))!.photos_shortcut_id!)!.trashed).toBeFalsy();
  });

  it("a failed photo link is stored, the workspace is made all the same, and the job tries again", async () => {
    const e = await event();
    photos.failNext = 1;
    await expect(sync(e.id)).rejects.toThrow(/link to the photo folder/);
    expect(await wsRow(e.id)).toMatchObject({ sync_error: null, photos_error: "Fake Drive API failure" });
    expect((await wsRow(e.id))!.info_doc_id).toBeTruthy();
    await sync(e.id);
    expect((await wsRow(e.id))!.photos_error).toBeNull();
  });
});

it("a folder in a semester named the old way is renamed and moved like any other", async () => {
  const e = await event({ title: "Old place" });
  const f = await photos.ensureFolder(["WiSe_96-97", "2097-02-10 Old place"]);
  await admin.from("event_photo_folders").insert({ event_id: e.id, folder_id: f.id, folder_url: f.url, folder_path: "WiSe_96-97/2097-02-10 Old place" });
  await run("drive.ensure_folder", e.id);
  expect(pathOf(photos, f.id)).toBe("WiSe_96-97/2097-02-10 Old place");
  await change(e.id, { title: "Renamed", starts_at: "2097-04-02T10:00:00Z" });
  await run("drive.ensure_folder", e.id);
  expect(pathOf(photos, f.id)).toBe("Public Events/2097 SoSe/2097-04-02 Renamed");
});

describe("what the Docs say to every member", () => {
  it("nothing private, on the first export and on every refresh, no names; the Docs of before are left alone and not listed", async () => {
    const e = await event({ title: "Private things" });
    const secret = (what: string) => `SECRET-${what}`;
    await P.savePlaybook(await actionContext(USERS.oc), {
      event_id: e.id,
      materials: [{ name: secret("material"), qty: "3", note: secret("vendor") }],
      prep: [{ task: secret("prep +49 170 0000000"), lead_days: 3, done: false }],
    });
    const { error } = await admin.from("event_reports").upsert(
      {
        event_id: e.id, intl_participants: 4711, organizers: 1, went_well: secret("well"), could_be_better: secret("worse"), recommendations: secret("next"),
        contacts: secret("contact"), money_note: secret("money"),
      },
      { onConflict: "event_id" }
    );
    expect(error).toBeNull();
    await change(e.id, { cancel_reason: secret("reason") });
    const { error: d } = await admin.from("descriptions").upsert({ event_id: e.id, fields: { title: secret("draft"), intro: secret("draft") }, approved_fields: { title: "x", intro: secret("unpublished") } } as never, { onConflict: "event_id" });
    expect(d).toBeNull();

    // Docs of the previous version.
    const semester = await ws.ensureFolder(["2096 WiSe"]);
    const folder = await ws.ensureChild(semester.id, "2097-02-10 Private things");
    for (const id of ["old-desc", "old-info"]) ws.docs.set(id, { folder: folder.id, name: id === "old-info" ? "Event info" : "Event description", html: secret("old") });
    await admin.from("event_workspaces").upsert({ event_id: e.id, folder_id: folder.id, folder_url: folder.url, folder_path: "2096 WiSe/2097-02-10 Private things", description_doc_id: "old-desc", info_doc_id: "old-info" }, { onConflict: "event_id" });
    const before = JSON.stringify([ws.docs.get("old-desc"), ws.docs.get("old-info")]);

    const live = () => [...ws.docs].filter(([id, x]) => !x.trashed && !id.startsWith("old-")).map(([, x]) => x);
    for (const step of [{}, { title: "Private things 2" }, { status: "cancelled" }, { status: "confirmed" }]) {
      if (Object.keys(step).length) await change(e.id, step);
      await sync(e.id);
      expect(live()).toHaveLength(3);
      for (const doc of live()) {
        expect(doc.html).not.toContain("SECRET");
        expect(doc.html).not.toContain("4711");
        for (const u of [USERS.oc, USERS.helper]) expect(doc.html).not.toContain(u.name);
      }
    }
    // Not proven to be the app's: listed for IT, neither changed nor binned, and not offered in the app.
    expect(JSON.stringify([ws.docs.get("old-desc"), ws.docs.get("old-info")])).toBe(before);
    expect((await admin.from("drive_old_exports").select("file_id").eq("event_id", e.id).order("file_id")).data!.map((o) => o.file_id)).toEqual(["old-desc", "old-info"]);
    expect(((await wsRow(e.id))!.files as Array<{ id: string }>).some((f) => f.id.startsWith("old-"))).toBe(false);
    await admin.from("drive_old_exports").delete().eq("event_id", e.id);
    expect(await info(e.id)).toContain("<b>OC:</b> 1<br><b>Helpers:</b> 1");
    expect(await info(e.id)).toContain("/playbook");

    // Published: the approved text, as in Chat.
    await admin.from("descriptions").update({ approved_fields: { title: "x", intro: "Hello everybody" }, published_at: new Date().toISOString() } as never).eq("event_id", e.id);
    await sync(e.id);
    expect(ws.docs.get((await wsRow(e.id))!.description_doc_id!)!.html).toContain("Hello everybody");
  });
});

describe("an album's real place", () => {
  const put = (id: string, parent: string) => void (photos.folders.get(id)!.parent = parent);
  const at = async (id: string) => {
    await sync(id);
    const r = (await photoRow(id))!;
    return [r.drive_problem, r.folder_path];
  };

  it.each([["everyone", "Public Events", "Internal Events"], ["members", "Internal Events", "Public Events"]] as const)("an album for %s moved under the other area, into a semester of the same name, same readers: stopped, unchanged, not linked; rescheduled as well", async (audience, own, other) => {
    const e = await event({ title: "Astray" });
    if (audience === "members") await change(e.id, { audience });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    const home = photos.folders.get(id)!.parent;
    const wrong = await photos.ensureFolder([other, "2096 WiSe"]);
    put(id, wrong.id);
    expect(await photos.readers(home)).toEqual(await photos.readers(wrong.id));
    expect(await at(e.id)).toEqual(["place", `${other}/2096 WiSe/2097-02-10 Astray`]);
    await change(e.id, { starts_at: "2097-05-10T18:00:00Z", title: "Astray 2" });
    for (let i = 0; i < 2; i++) expect(await at(e.id)).toEqual(["place", `${other}/2096 WiSe/2097-02-10 Astray`]);
    expect(photos.folders.get(id)).toMatchObject({ name: "2097-02-10 Astray", parent: wrong.id });
    expect((await photoRow(e.id))!.folder_url).toBeNull();
    expect(((await wsRow(e.id))!.files as Array<{ name: string }>).some((f) => f.name === "Photos")).toBe(false);
    expect((await (await as(USERS.admin)).rpc("drive_repairs")).data!.find((r) => r.event_id === e.id)).toMatchObject({ photos_problem: "place" });
    // Back where the app had put it: goes on, to where the event is now.
    put(id, home);
    expect(await at(e.id)).toEqual([null, `${own}/2097 SoSe/2097-05-10 Astray 2`]);
    expect(pathOf(photos, id)).toBe(`${own}/2097 SoSe/2097-05-10 Astray 2`);
  });

  it("a row of before, without a known parent: the same", async () => {
    const e = await event({ title: "Old row" });
    const f = await photos.ensureFolder(["Internal Events", "2096 WiSe", "2097-02-10 Old row"]);
    await photos.ensureFolder(["Public Events", "2096 WiSe"]);
    await admin.from("event_photo_folders").upsert({ event_id: e.id, folder_id: f.id, folder_url: f.url, folder_path: "Public Events/2096 WiSe/2097-02-10 Old row" }, { onConflict: "event_id" });
    expect(await at(e.id)).toEqual(["place", "Internal Events/2096 WiSe/2097-02-10 Old row"]);
    expect(photos.folders.get(f.id)!.stamp).toBeUndefined();
  });

  it.each([["under Network Events", ["Network Events", "96/97 WiSe"]], ["in a folder nobody knows", ["Sorted", "2096 WiSe"]], ["right at the top", []]] as const)("put %s by hand: it stays, people's links too, and the app neither renames, counts nor links it", async (_, path) => {
    const e = await event({ title: "Shelf" });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    const home = photos.folders.get(id)!.parent;
    ws.shortcuts.set(`team-${e.id}`, { folder: (await wsRow(e.id))!.folder_id!, name: "Our photos", target: id });
    expect(await info(e.id)).toContain(id);
    put(id, path.length ? (await photos.ensureFolder([...path])).id : photos.root);
    const where = [...path.map((p) => p.replace("/", "-")), "2097-02-10 Shelf"].join("/");
    expect(await at(e.id)).toEqual(["place", where]);
    await change(e.id, { starts_at: "2097-05-10T18:00:00Z" });
    expect(await at(e.id)).toEqual(["place", where]);
    expect(await run("drive.count_photos", e.id)).toEqual({ stopped: "place" });
    expect(photos.folders.get(id)!.name).toBe("2097-02-10 Shelf");
    expect(await info(e.id)).not.toContain(id);
    expect(ws.shortcuts.get(`team-${e.id}`)!.trashed).toBeUndefined();
    put(id, home);
    expect(await at(e.id)).toEqual([null, "Public Events/2097 SoSe/2097-05-10 Shelf"]);
    expect(await info(e.id)).toContain(id);
  });

  it.each([["Network Events"], ["Sorted"], ["Internal Events"], [null]])("the whole semester was moved under %s, the album in it untouched, and the event is rescheduled: nothing is made, moved, renamed, counted or linked", async (under) => {
    const e = await event({ title: "Taken along" });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    const semester = photos.folders.get(id)!.parent;
    const area = photos.folders.get(semester)!.parent;
    photos.folders.get(semester)!.parent = under ? (await photos.ensureFolder([under])).id : photos.root;
    const before = JSON.stringify([...photos.folders]);
    await change(e.id, { starts_at: "2097-05-10T18:00:00Z", title: "Taken along 2" });
    const where = [...(under ? [under] : []), "2096 WiSe", "2097-02-10 Taken along"].join("/");
    for (let i = 0; i < 2; i++) expect(await at(e.id)).toEqual(["place", where]);
    expect(await run("drive.count_photos", e.id)).toEqual({ stopped: "place" });
    expect(JSON.stringify([...photos.folders])).toBe(before);
    expect((await photoRow(e.id))!.folder_url).toBeNull();
    expect(await info(e.id)).not.toContain(id);
    // Put back: on to where the event is now.
    photos.folders.get(semester)!.parent = area;
    expect(await at(e.id)).toEqual([null, "Public Events/2097 SoSe/2097-05-10 Taken along 2"]);
  });

  it("made, the answer lost, and its semester moved away before the retry; the event is rescheduled too: stopped, nothing made", async () => {
    await sync((await event()).id);
    const e = await event({ title: "Lost and moved" });
    photos.loseNextAnswer = true;
    await expect(run("drive.ensure_folder", e.id)).rejects.toThrow(/answer got lost/);
    const [semester] = [...photos.folders].find(([, f]) => f.name === "2096 WiSe")!;
    photos.folders.get(semester)!.parent = (await photos.ensureFolder(["Network Events"])).id;
    await change(e.id, { starts_at: "2097-05-10T18:00:00Z" });
    const before = JSON.stringify([...photos.folders]);
    expect(await run("drive.ensure_folder", e.id)).toEqual({ stopped: "place" });
    expect(JSON.stringify([...photos.folders])).toBe(before);
  });

  it("after a move the app looks again: closed to some there, or not there at all, is not ok", async () => {
    const e = await event({ title: "Looked again" });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    const patch = photos.patchNode.bind(photos);
    photos.patchNode = async (...a) => {
      await patch(...a);
      if (a[1].move) photos.only.set(id, ["board:reader"]);
    };
    await change(e.id, { starts_at: "2097-05-10T18:00:00Z" });
    expect(await at(e.id)).toEqual(["restricted", "Public Events/2097 SoSe/2097-05-10 Looked again"]);
    expect(await info(e.id)).not.toContain(id);
    photos.only.delete(id);
    photos.patchNode = async (i, p) => patch(i, { ...p, move: undefined });
    await change(e.id, { starts_at: "2097-11-10T18:00:00Z" });
    await expect(run("drive.ensure_folder", e.id)).rejects.toThrow(/not where the app moved it/);
    photos.patchNode = patch;
    expect(await at(e.id)).toEqual([null, "Public Events/2097 WiSe/2097-11-10 Looked again"]);
  });

  it("sorted into a folder of its own within its semester: fine, and the path says so", async () => {
    const e = await event({ title: "Sub" });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    put(id, (await photos.ensureFolder(["Public Events", "2096 WiSe", "Big ones"])).id);
    expect(await at(e.id)).toEqual([null, "Public Events/2096 WiSe/Big ones/2097-02-10 Sub"]);
  });

  it("an event of long ago without an album in the app: none is made next to one somebody made, whatever that is called", async () => {
    const e = await event({ title: "Long ago", starts_at: "2025-05-10T18:00:00Z", status: "completed" });
    await ask(e.id);
    await photos.ensureFolder(["Public Events", "2025 SoSe", "Long ago (no date)"]);
    const count = photos.folders.size;
    await sync(e.id);
    expect(await run("drive.ensure_folder", e.id)).toEqual({ skipped: "event not running" });
    expect(photos.folders.size).toBe(count);
    expect((await wsRow(e.id))!.photos_error).toBeNull();
  });

  it("an album of long ago the app knows, without a date in its name: looked at, stamped, and nothing else", async () => {
    const e = await event({ title: "Undated", starts_at: "2025-05-10T18:00:00Z", status: "completed" });
    await ask(e.id);
    const f = await photos.ensureFolder(["Public Events", "SoSe_25", "6_SPORT_EVENTS", "Undated"]);
    await admin.from("event_photo_folders").upsert({ event_id: e.id, folder_id: f.id, folder_url: f.url, folder_path: "Public Events/2025 SoSe/2025-05-10 Undated" }, { onConflict: "event_id" });
    expect(await at(e.id)).toEqual([null, "Public Events/SoSe_25/6_SPORT_EVENTS/Undated"]);
    // Sorted: out of the category folder, and the semester called as the app calls it.
    const semester = photos.folders.get(photos.folders.get(f.id)!.parent)!.parent;
    put(f.id, semester);
    photos.folders.get(semester)!.name = "2025 SoSe";
    for (let i = 0; i < 2; i++) expect(await at(e.id)).toEqual([null, "Public Events/2025 SoSe/Undated"]);
    expect(pathOf(photos, f.id)).toBe("Public Events/2025 SoSe/Undated");
  });

  it("no workspace drive set up: the albums are made all the same", async () => {
    const e = await event({ title: "Photos only" });
    const off = { root: "", readers: async () => { throw new Error("not configured"); } } as unknown as MemoryDriveClient;
    expect(await run("drive.ensure_folder", e.id, {}, { ...deps, google: { ...deps.google, workspaces: off } })).toEqual({ folder: "Public Events/2096 WiSe/2097-02-10 Photos only" });
  });

  it("now for members only, but the move is not possible: not linked from there", async () => {
    const e = await event({ title: "Blocked" });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    // Fewer people may open the other area: moving would take the album away from some.
    const internal = await photos.ensureFolder(["Internal Events"]);
    photos.only.set(internal.id, ["board:reader"]);
    await change(e.id, { audience: "members", title: "Blocked 2" });
    const semester = await photos.ensureChild(internal.id, "2096 WiSe");
    photos.only.set(semester.id, ["board:reader"]);
    photos.only.set(photos.root, ["members:reader", "board:reader"]);
    photos.only.set(id, ["members:reader"]);
    expect(await at(e.id)).toEqual(["place", "Public Events/2096 WiSe/2097-02-10 Blocked"]);
    expect(photos.folders.get(id)!.name).toBe("2097-02-10 Blocked");
    expect(await info(e.id)).not.toContain(id);
  });

  it("in its place, but closed to some who may open the workspace: not linked until that is undone", async () => {
    const e = await event({ title: "Closed" });
    await sync(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    for (const only of [["board:reader"], ["members:reader~until 2097-04-01T00:00:00Z"], []]) {
      photos.only.set(id, only);
      expect((await at(e.id))[0]).toBe("restricted");
      expect(await info(e.id)).not.toContain(id);
    }
    // Open to more people: a public album may be.
    photos.only.set(id, ["members:reader", "guest:reader"]);
    expect((await at(e.id))[0]).toBeNull();
    expect(await info(e.id)).toContain(id);
  });

  it("real Drive: no album without the area's id, none under a folder that only has its name; a new semester is made there", async () => {
    const real = { ...deps, google: { ...deps.google, mode: "real" as const } };
    const ensure = (id: string) => run("drive.ensure_folder", id, {}, real);
    const e = await event({ title: "Real" });
    const named = await photos.ensureFolder(["Public Events"]);
    await expect(ensure(e.id)).rejects.toThrow(/"Public Events" is not set up/);
    expect(photos.folders.size).toBe(1);
    photos.folders.set("reviewed", { parent: photos.root, name: "Albums" });
    await admin.from("drive_containers").insert({ root_id: photos.root, path: "Public Events", folder_id: "reviewed" });
    await ensure(e.id);
    const id = (await photoRow(e.id))!.folder_id!;
    expect(pathOf(photos, id)).toBe("Albums/2096 WiSe/2097-02-10 Real");
    expect([...photos.folders.values()].some((f) => f.parent === named.id)).toBe(false);
    // The area itself was moved or is in the bin: nothing happens to its albums.
    await change(e.id, { title: "Real 2" });
    for (const wrong of [{ parent: named.id }, { trashed: true }]) {
      const area = photos.folders.get("reviewed")!;
      const was = { ...area };
      Object.assign(area, wrong);
      await expect(ensure(e.id)).rejects.toThrow(/was moved|in the bin/);
      expect(photos.folders.get(id)!.name).toBe("2097-02-10 Real");
      photos.folders.set("reviewed", was);
    }
    await ensure(e.id);
    expect(photos.folders.get(id)!.name).toBe("2097-02-10 Real 2");
    // For members: that area has no id.
    await change(e.id, { audience: "members" });
    await expect(ensure(e.id)).rejects.toThrow(/"Internal Events" is not set up/);
    expect(pathOf(photos, id)).toBe("Albums/2096 WiSe/2097-02-10 Real 2");
  });
});

describe("the team's plan (Event plan and handover)", () => {
  const plans = () => [...ws.docs].filter(([, d]) => d.stamp?.kind === "plan");
  const again = async (id: string) => P.remakeEventFile(await actionContext(USERS.oc), { event_id: id, file: "plan" });

  it("made once for an event ahead; whatever the team does with it, the app never writes, locks, renames or replaces it", async () => {
    const e = await event({ title: "Planned" });
    await sync(e.id);
    const [[id, doc]] = plans() as [[string, (typeof ws.docs) extends Map<string, infer D> ? D : never]];
    expect(doc.locked).toBeFalsy();
    for (const u of [USERS.oc, USERS.helper]) expect(doc.html).not.toContain(u.name);
    Object.assign(doc, { html: "ours", name: "Our plan" });
    const before = JSON.stringify(doc);
    for (const step of [{ title: "Planned 2" }, { starts_at: "2097-03-10T18:00:00Z" }, { status: "cancelled" }, { status: "confirmed" }]) {
      await change(e.id, step);
      await sync(e.id);
      expect(JSON.stringify(doc)).toBe(before);
    }
    expect(plans()).toHaveLength(1);
    expect((await wsRow(e.id))!.plan_doc_id).toBe(id);
    expect(((await wsRow(e.id))!.files as Array<{ id: string; app: boolean }>).find((f) => f.id === id)!.app).toBe(false);

    // The app forgot it: found by its stamp.
    await admin.from("event_workspaces").update({ plan_doc_id: null }).eq("event_id", e.id);
    await sync(e.id);
    expect((await wsRow(e.id))!.plan_doc_id).toBe(id);

    // In the bin: said, not made again before somebody asks.
    doc.trashed = true;
    await sync(e.id);
    await sync(e.id);
    expect(plans()).toHaveLength(1);
    expect((await wsRow(e.id))!.file_problems).toEqual({ plan: "trashed" });
    expect((await again(e.id)).ok).toBe(true);
    await sync(e.id);
    expect(plans().filter(([, d]) => !d.trashed)).toHaveLength(1);
    expect((await wsRow(e.id))!.file_problems).toEqual({});
  });

  it("the answer gets lost: the retry finds the same one", async () => {
    const e = await event();
    const create = ws.createDoc.bind(ws);
    ws.createDoc = async (...a) => {
      const made = await create(...a);
      if (a[3]?.kind !== "plan") return made;
      ws.createDoc = create;
      throw new Error("the answer got lost");
    };
    await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
    await sync(e.id);
    expect(plans()).toHaveLength(1);
    expect((await wsRow(e.id))!.plan_doc_id).toBe(plans()[0]![0]);
  });

  it("the answer gets lost, and what was made is put in the bin before the app knew its id: nothing new until somebody asks; the same for the one made then", async () => {
    const e = await event();
    const create = ws.createDoc.bind(ws);
    const lose = () => {
      ws.createDoc = async (...a) => {
        const made = await create(...a);
        if (a[3]?.kind !== "plan") return made;
        ws.createDoc = create;
        throw new Error("the answer got lost");
      };
    };
    lose();
    await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
    for (const round of [1, 2]) {
      expect(plans()).toHaveLength(round);
      plans().at(-1)![1].trashed = true;
      for (let i = 0; i < 2; i++) await sync(e.id);
      expect(plans()).toHaveLength(round);
      expect(await wsRow(e.id)).toMatchObject({ plan_doc_id: null, file_problems: { plan: "trashed" } });
      if (round === 1) lose();
      expect((await again(e.id)).ok).toBe(true);
      if (round === 1) await expect(sync(e.id)).rejects.toThrow(/answer got lost/);
    }
    await sync(e.id);
    expect(plans().filter(([, d]) => !d.trashed)).toHaveLength(1);
    // Asked for once: another one is not made by asking again.
    expect((await again(e.id)).ok).toBe(false);
  });

  it("moved out of the workspace, known by its id or only by its stamp: said, not counted as there, not made again; back in a subfolder it is fine", async () => {
    const e = await event();
    await sync(e.id);
    const [[id, doc]] = plans() as [ReturnType<typeof plans>[number]];
    const home = doc.folder;
    doc.folder = ws.root;
    for (const known of [id, null]) {
      await admin.from("event_workspaces").update({ plan_doc_id: known }).eq("event_id", e.id);
      await sync(e.id);
      const row = (await wsRow(e.id))!;
      expect(row).toMatchObject({ plan_doc_id: known, file_problems: { plan: "moved_out" } });
      expect((row.files as Array<{ id: string }>).some((f) => f.id === id)).toBe(false);
    }
    doc.folder = (await ws.ensureChild(home, "Planning")).id;
    await sync(e.id);
    expect(await wsRow(e.id)).toMatchObject({ plan_doc_id: id, file_problems: {} });
    expect(plans()).toHaveLength(1);
  });

  it("the team's own, also in a subfolder: the app asks, makes none, and links the chosen one; a PDF or shortcut of such a name is none", async () => {
    const e = await event({ status: "scheduled" });
    const home = await ws.ensureFolder(["Local Events", series.name]);
    await admin.from("drive_containers").upsert([{ root_id: ws.root, path: "Local Events", folder_id: ws.folders.get(home.id)!.parent }, { root_id: ws.root, path: `series:${series.id}`, folder_id: home.id }], { onConflict: "root_id,path" });
    const f = await ws.ensureChild(home.id, "2096 WiSe - 2097-02-10 With a plan");
    await admin.from("event_workspaces").update({ folder_id: f.id, folder_url: f.url }).eq("event_id", e.id);
    const sub = await ws.ensureChild(f.id, "Planning");
    ws.addFile(f.id, "Event plan.pdf");
    ws.shortcuts.set("a-shortcut", { folder: f.id, name: "Event plan", target: "x" });
    ws.docs.set("nested-plan", { folder: sub.id, name: "Handover Berlin", html: "ours" });
    await change(e.id, { status: "confirmed" });
    for (let i = 0; i < 2; i++) await sync(e.id);
    expect(plans()).toHaveLength(0);
    expect(await wsRow(e.id)).toMatchObject({ plan_doc_id: null, plan_found: [{ id: "nested-plan", name: "Handover Berlin" }], file_problems: { plan: "choose" } });

    const pick = async (who: (typeof USERS)[keyof typeof USERS], document: string) => P.chooseEventPlan(await actionContext(who), { event_id: e.id, document });
    expect(await pick(USERS.member, "nested-plan")).toMatchObject({ ok: false, error: "forbidden" });
    expect((await (await as(USERS.member)).rpc("choose_event_plan", { event: e.id, file_id: "nested-plan" })).error?.code).toBe("42501");
    expect((await pick(USERS.oc, "not a link")).ok).toBe(false);
    expect((await pick(USERS.oc, "https://docs.google.com/document/u/0/d/nested-plan/edit?tab=t.0")).ok).toBe(true);
    for (let i = 0; i < 2; i++) await sync(e.id);
    const row = (await wsRow(e.id))!;
    expect(row).toMatchObject({ plan_doc_id: "nested-plan", plan_found: [], file_problems: {} });
    expect((row.files as Array<{ id: string; app: boolean }>).find((x) => x.id === "nested-plan")!.app).toBe(false);
    expect(ws.docs.get("nested-plan")).toMatchObject({ html: "ours", name: "Handover Berlin" });
    expect(ws.docs.get("nested-plan")!.stamp ?? null).toBeNull();
    expect(plans()).toHaveLength(0);

    // Something that cannot be it.
    ws.docs.set("elsewhere-doc", { folder: ws.root, name: "Plan", html: "x" });
    for (const [doc, why] of [[row.info_doc_id!, "conflict"], ["elsewhere-doc", "moved_out"], ["no-such-file", "missing"]] as const) {
      expect((await pick(USERS.oc, doc)).ok).toBe(true);
      await sync(e.id);
      expect((await wsRow(e.id))!.file_problems).toEqual({ plan: why });
    }
    // None of them: only then the app makes one – once the one it found is said not to be it, too.
    await again(e.id);
    await sync(e.id);
    expect((await wsRow(e.id))!.file_problems).toEqual({ plan: "choose" });
    await again(e.id);
    await sync(e.id);
    expect(plans()).toHaveLength(1);
    expect((await wsRow(e.id))!.file_problems).toEqual({});
  });

  it("another one chosen after the app made its own: both stay as they are; one that not every editor can edit is said to be so, while the event is ahead", async () => {
    const e = await event();
    await sync(e.id);
    const folder = (await wsRow(e.id))!.folder_id!;
    const [[own, made]] = plans() as [ReturnType<typeof plans>[number]];
    const before = JSON.stringify(made);
    ws.docs.set("ours-too", { folder, name: "Checklist Berlin", html: "ours" });
    expect((await P.chooseEventPlan(await actionContext(USERS.oc), { event_id: e.id, document: "ours-too" })).ok).toBe(true);
    const state = async () => {
      await sync(e.id);
      const row = (await wsRow(e.id))!;
      return [row.plan_doc_id, row.file_problems];
    };
    expect(await state()).toEqual(["ours-too", {}]);
    expect(JSON.stringify(ws.docs.get(own))).toBe(before);
    expect(plans()).toHaveLength(1);

    const doc = ws.docs.get("ours-too")!;
    doc.locked = true;
    expect(await state()).toEqual(["ours-too", { plan: "readonly" }]);
    doc.locked = false;
    ws.only.set(ws.root, ["members:writer"]);
    ws.only.set("ours-too", ["members:reader", "oc:writer"]);
    expect(await state()).toEqual(["ours-too", { plan: "readonly" }]);
    ws.only.delete("ours-too");
    expect(await state()).toEqual(["ours-too", {}]);
    // Over: the team may close it.
    doc.locked = true;
    await change(e.id, { starts_at: "2026-11-10T18:00:00Z", ends_at: "2026-11-10T21:00:00Z", status: "completed" });
    expect(await state()).toEqual(["ours-too", {}]);
    expect(ws.docs.get("ours-too")).toMatchObject({ html: "ours", name: "Checklist Berlin" });
  });

  it("found again only by its stamp: the same look at who may edit it; when Drive does not say, that is said", async () => {
    const e = await event();
    await sync(e.id);
    const [[id, doc]] = plans() as [ReturnType<typeof plans>[number]];
    const state = async (forget = true) => {
      if (forget) await admin.from("event_workspaces").update({ plan_doc_id: null }).eq("event_id", e.id);
      await sync(e.id);
      const row = (await wsRow(e.id))!;
      return [row.plan_doc_id, row.file_problems];
    };
    doc.locked = true;
    expect(await state()).toEqual([id, { plan: "readonly" }]);
    expect(await state(false)).toEqual([id, { plan: "readonly" }]);
    doc.locked = false;
    ws.only.set(id, []);
    expect(await state()).toEqual([id, { plan: "unclear" }]);
    expect(await state(false)).toEqual([id, { plan: "unclear" }]);
    ws.only.delete(id);
    expect(await state()).toEqual([id, {}]);
    expect(plans()).toHaveLength(1);
  });

  it("none for an event that is over, or where the team has one", async () => {
    const over = await event({ starts_at: "2026-11-10T18:00:00Z", ends_at: "2026-11-10T21:00:00Z" });
    await sync(over.id);
    expect(plans()).toHaveLength(0);
    const e = await event();
    const create = ws.createFolder.bind(ws);
    ws.createFolder = async (o) => {
      const node = await create(o);
      if (o.stamp?.kind === "workspace") ws.docs.set("their-plan", { folder: node.id, name: "Event Plan 2097", html: "ours" });
      return node;
    };
    await sync(e.id);
    expect(plans()).toHaveLength(0);
    expect(ws.docs.get("their-plan")!.html).toBe("ours");
  });
});
