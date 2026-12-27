// scripts/drive-places/check.mjs: the reviewed folders against a (fake) Drive, before the jobs are resumed. The semesters
// are called as they really are in the photo drive (2026-12-26).
import { beforeEach, expect, it } from "vitest";
import { MemoryDriveClient } from "@/lib/google/fakes";
import { wider } from "@/lib/jobs/driveFolders";
import { semesterMeant } from "@/lib/photos";
import { checkPlaces } from "../../scripts/drive-places/check.mjs";

const PUBLIC = ["SoSe_19", "SoSe_20", "SoSe_22", "SoSe_23", "SoSe_24", "SoSe_25", "SoSe_26", "WiSe_19-20", "WiSe_20-21", "WiSe_21-22", "WiSe_22-23", "WiSe_23-24", "WiSe_24-25", "WiSe_25-26", "WiSe_26-27"];
const INTERNAL = ["SoSe_2024", "SoSe_2026", "WiSe_2024", "Wise_26"];
const CATEGORIES = ["Network Events", "Internal Events", "Weekend Trips", "Hikes", "Day Trips", "Local Events"];
let workspaces: MemoryDriveClient;
let photos: MemoryDriveClient;
let list: { drive: string; categories: Record<string, string>; series: Array<{ category: string; name: string; folder_id: string }>; photos_drive: string; photos: Record<string, string> };
const check = (): Promise<{ wrong: string[]; notes: string[] }> => checkPlaces(list, { workspaces, photos, semesterMeant, wider, current: "2026 WiSe" });
const state = () => JSON.stringify([[...workspaces.folders], [...photos.folders]]);

beforeEach(async () => {
  [workspaces, photos] = [new MemoryDriveClient("ws"), new MemoryDriveClient("ph")];
  const id = async (d: MemoryDriveClient, ...path: string[]) => (await d.ensureFolder(path)).id;
  for (const s of PUBLIC) await id(photos, "Public Events", s);
  for (const s of INTERNAL) await id(photos, "Internal Events", s);
  await id(photos, "Network Events", "26/27 WiSe");
  const categories: Record<string, string> = {};
  for (const c of CATEGORIES) categories[c] = await id(workspaces, c);
  list = {
    drive: "ws",
    categories,
    series: [{ category: "Hikes", name: "Herzogstand", folder_id: await id(workspaces, "Hikes", "Herzogstand") }],
    photos_drive: "ph",
    photos: {
      "Public Events": await id(photos, "Public Events"),
      "Public Events/2026 WiSe": await id(photos, "Public Events", "WiSe_26-27"),
      "Internal Events": await id(photos, "Internal Events"),
      "Internal Events/2026 WiSe": await id(photos, "Internal Events", "Wise_26"),
    },
  };
});

it("everything in its place: nothing wrong and nothing changed; the semesters of before are only named", async () => {
  const before = state();
  const { wrong, notes } = await check();
  expect(wrong).toEqual([]);
  expect(notes).toHaveLength(PUBLIC.length + INTERNAL.length - 2);
  expect(state()).toBe(before);
});

it("the semesters of before renamed as the app calls them, or on the list by id: nothing left to say", async () => {
  for (const [id, f] of photos.folders) {
    const semester = semesterMeant(f.name);
    if (!semester || semester === "2026 WiSe") continue;
    const area = photos.folders.get(f.parent)!.name;
    if (area === "Public Events") f.name = semester;
    else list.photos[`${area}/${semester}`] = id;
  }
  expect(await check()).toEqual({ wrong: [], notes: [] });
});

it("the version before made a second winter, or a second area: stop", async () => {
  await photos.ensureChild(list.photos["Public Events"]!, "2026 WiSe");
  photos.folders.set("again", { parent: "ph", name: "Internal Events" });
  expect((await check()).wrong).toEqual(["Public Events/2026 WiSe: 2 folders (WiSe_26-27, 2026 WiSe)", 'Photos: there is a second folder "Internal Events"']);
});

it("two semesters of the right area, swapped: each is named", async () => {
  const summer = [...photos.folders].find(([, f]) => f.name === "SoSe_26")![0];
  list.photos["Public Events/2026 SoSe"] = list.photos["Public Events/2026 WiSe"]!;
  list.photos["Public Events/2026 WiSe"] = summer;
  expect((await check()).wrong).toEqual(['Photos: the folder listed as Public Events/2026 WiSe is called "SoSe_26"', 'Photos: the folder listed as Public Events/2026 SoSe is called "WiSe_26-27"']);
});

it("categories swapped, with no series at all, or two series of one category: each is named", async () => {
  const c = { ...list.categories };
  const all = list.series;
  list.series = [];
  Object.assign(list.categories, { Hikes: c["Day Trips"], "Day Trips": c.Hikes });
  expect((await check()).wrong.sort()).toEqual(['Day Trips: the folder on the list is called "Hikes"', 'Hikes: the folder on the list is called "Day Trips"']);
  list.categories = c;
  const other = await workspaces.ensureChild(c.Hikes!, "Wank");
  list.series = [{ ...all[0]!, folder_id: other.id }, { category: "Hikes", name: "Wank", folder_id: all[0]!.folder_id }];
  expect((await check()).wrong).toEqual(['Hikes / Herzogstand: the folder on the list is called "Wank"', 'Hikes / Wank: the folder on the list is called "Herzogstand"']);
});

it("the two areas swapped, one folder twice, something missing", async () => {
  const p = { ...list.photos };
  list.photos = { "Public Events": p["Internal Events"]!, "Internal Events": p["Public Events"]!, "Public Events/2026 WiSe": p["Internal Events/2026 WiSe"]!, "Internal Events/2026 WiSe": p["Public Events/2026 WiSe"]! };
  expect((await check()).wrong.filter((w) => /^Photos: (Public|Internal) Events: .*is called/.test(w))).toHaveLength(2);
  list.photos = { ...p, "Internal Events/2026 WiSe": p["Public Events/2026 WiSe"]! };
  expect((await check()).wrong.join()).toMatch(/has the same folder as Photos: Public Events\/2026 WiSe/);
  list.photos = { "Public Events": p["Public Events"]! };
  expect((await check()).wrong).toEqual(['Public Events/2026 WiSe: "WiSe_26-27" is not on the list', "Photos: Internal Events is not on the list"]);
  list.photos = p;
  delete list.categories.Hikes;
  expect((await check()).wrong.join()).toMatch(/Hikes is not on the list.*Hikes \/ Herzogstand: no such category/);
});

it("this winter or a later semester has to be on the list, whatever it is called; a folder elsewhere, in the bin or gone", async () => {
  await photos.ensureChild(list.photos["Public Events"]!, "2027 SoSe");
  workspaces.folders.get(list.series[0]!.folder_id)!.parent = list.categories["Day Trips"]!;
  photos.folders.get(list.photos["Internal Events/2026 WiSe"]!)!.trashed = true;
  list.categories["Local Events"] = "gone";
  const { wrong } = await check();
  expect(wrong).toHaveLength(4);
  expect(wrong.join("\n")).toMatch(/Local Events is not there[^]*Hikes \/ Herzogstand lies somewhere else[^]*"2027 SoSe" is not on the list[^]*Internal Events\/2026 WiSe is in the bin/);
  expect(wrong.join()).not.toContain(list.series[0]!.folder_id);
});

it("somebody may open the workspaces but not the photos; a list for other drives", async () => {
  photos.only.set("ph", ["board:reader"]);
  expect((await check()).wrong).toEqual(["Somebody who may open the workspace drive may not open the photo drive"]);
  list.photos_drive = "other";
  expect((await check()).wrong).toEqual(["The list is for another photo drive than the settings"]);
});
