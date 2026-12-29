// The event's Drive workspace (2026-12-21): made for running events, the
// app's two Docs exported (description and info with the playbook), the
// folder's files listed; the next run copies the team's material (not the
// app's Docs) into a subfolder; only the event's team asks for either.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVICE_ROLE_KEY, SUPABASE_URL, USERS, admin, as, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as P from "@/lib/actions/playbook";
import { runDueJobs } from "@/lib/jobs/runner";
import { HANDLERS } from "@/lib/jobs/handlers";
import { googleClients } from "@/lib/google";
import { coerceFiles } from "@/lib/playbook";

const root = `fake-ws-root-${crypto.randomUUID().slice(0, 8)}`;
const photoRoot = `fake-ws-photos-${crypto.randomUUID().slice(0, 8)}`;
const deps = { admin, google: googleClients(admin, { GOOGLE_MODE: "fake", DRIVE_PHOTOS_FOLDER_ID: photoRoot, DRIVE_WORKSPACES_FOLDER_ID: root }), env: {}, baseUrl: "http://mesa.test" };
let past: string;
let next: string;
let series: string;
const created: string[] = [];

async function runWorkspaceJobs() {
  await admin.from("jobs").update({ run_after: new Date().toISOString() }).in("event_id", created).eq("status", "pending");
  await runDueJobs(deps, HANDLERS, { worker: "workspace-test" });
}
const files = async (id: string) => coerceFiles((await admin.from("event_workspaces").select("files").eq("event_id", id).single()).data?.files);

beforeAll(async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_ROLE_KEY;
  past = (await createEvent({ title: "Scavenger Hunt WS", starts_at: hoursFromNow(-48), oc: USERS.oc, helpers: [USERS.helper] })).id;
  next = (await createEvent({ title: "Scavenger Hunt WS", starts_at: hoursFromNow(24 * 30), oc: USERS.volunteer1 })).id;
  created.push(past, next);
  const { data } = await admin.from("drive_series").insert({ category: "Local Events", name: `Scavenger Hunt ${root}` }).select("id").single();
  series = data!.id;
  expect((await admin.from("event_workspaces").upsert([past, next].map((event_id) => ({ event_id, series_id: series, asked_for: event_id === past })), { onConflict: "event_id" })).error).toBeNull();
});
afterAll(async () => {
  await admin.from("jobs").delete().in("event_id", created);
  await admin.from("events").delete().in("id", created);
  await admin.from("drive_series").delete().eq("id", series);
  const { data } = await admin.from("fake_drive_folders").select("id").in("parent_id", [root, photoRoot]);
  for (const f of data ?? []) await admin.from("fake_drive_folders").delete().eq("id", f.id);
});

describe("the workspace", () => {
  it("is made for a running event with the app's Docs", async () => {
    await P.savePlaybook(await actionContext(USERS.oc), { event_id: past, prep: [{ task: "Walk the route", lead_days: 3, done: false }] });
    await admin.from("event_reports").upsert({ event_id: past, intl_participants: 10, organizers: 1, went_well: "Fun", recommendations: "Test the route the day before." }, { onConflict: "event_id" });
    await runWorkspaceJobs();
    const list = await files(past);
    expect(list.filter((f) => f.app).map((f) => f.name).sort()).toEqual(["Event description", "Event info", "Photos"]);
    const { data: ws } = await admin.from("event_workspaces").select("folder_id, folder_path, info_doc_id").eq("event_id", past).single();
    // In the workspace drive, not the photo drive; the shortcut points at the event's photo folder there.
    expect(ws!.folder_path).toMatch(/^Local Events\/Scavenger Hunt .+\/\d{4} (SoSe|WiSe) - .+ Scavenger Hunt WS$/);
    const { data: category } = await admin.from("fake_drive_folders").select("parent_id").eq("id", (await admin.from("fake_drive_folders").select("parent_id").eq("id", ws!.folder_id!).single()).data!.parent_id).single();
    expect((await admin.from("fake_drive_folders").select("name, parent_id").eq("id", category!.parent_id).single()).data).toEqual({ name: "Local Events", parent_id: root });
    const { data: photos } = await admin.from("event_photo_folders").select("folder_id, folder_url").eq("event_id", past).single();
    expect(list.find((f) => f.name === "Photos")!.url).toBe(photos!.folder_url);
    const { data: photoParent } = await admin.from("fake_drive_folders").select("parent_id").eq("id", photos!.folder_id!).single();
    const { data: photoSemester } = await admin.from("fake_drive_folders").select("parent_id").eq("id", photoParent!.parent_id).single();
    const { data: photoArea } = await admin.from("fake_drive_folders").select("name, parent_id").eq("id", photoSemester!.parent_id).single();
    expect(photoArea).toEqual({ name: "Public Events", parent_id: photoRoot });
    const { data: info } = await admin.from("fake_drive_files").select("content").eq("id", ws!.info_doc_id!).single();
    // Every member can open the Doc: what the team wrote stays in the app (2026-12-27).
    expect(info!.content).not.toContain("Test the route the day before.");
    expect(info!.content).not.toContain("Walk the route");
    expect(info!.content).toContain("/playbook");
    expect(info!.content).toContain("don't write in here");
  });

  it("lets the next run copy the team's material, not the app's Docs", async () => {
    const { data: ws } = await admin.from("event_workspaces").select("folder_id").eq("event_id", past).single();
    await admin.from("fake_drive_files").insert({ id: `ws-route-${crypto.randomUUID().slice(0, 8)}`, folder_id: ws!.folder_id!, file_name: "Route map.png", mime_type: "image/png", size: 10 });
    expect(await P.copyWorkspaceMaterial(await actionContext(USERS.member), { event_id: next, from_event_id: past })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.copyWorkspaceMaterial(await actionContext(USERS.volunteer1), { event_id: next, from_event_id: past })).toMatchObject({ ok: true });
    await runWorkspaceJobs();
    const list = await files(next);
    const sub = list.find((f) => f.folder && f.name.startsWith("From the run on"));
    expect(sub).toBeTruthy();
    const { data: copied } = await admin.from("fake_drive_files").select("file_name").eq("folder_id", sub!.id);
    expect(copied!.map((c) => c.file_name)).toEqual(["Route map.png"]);
    // Members read the list.
    const { data: seen } = await (await as(USERS.member)).from("event_workspaces").select("copied_from").eq("event_id", next).single();
    expect(seen?.copied_from).toBe(past);
  });

  it("makes the series' folder again after demo data or tests deleted the fake one", async () => {
    const homes = async () => (await admin.from("drive_containers").select("folder_id").eq("root_id", root)).data!.map((c) => c.folder_id!);
    const before = await homes();
    expect(before.length).toBeGreaterThan(0);
    const { data: own } = await admin.from("event_workspaces").select("folder_id").eq("event_id", past).single();
    await admin.from("event_workspaces").update({ folder_id: null, folder_url: null, folder_path: null, parent_id: null, asked_for: true }).eq("event_id", past);
    await admin.from("fake_drive_folders").delete().in("id", [...before, own!.folder_id!]);
    expect(await homes()).toEqual([]);
    await HANDLERS["drive.workspace_sync"]!({ payload: { event_id: past } } as never, deps);
    expect(await homes()).toHaveLength(2);
  });
});
