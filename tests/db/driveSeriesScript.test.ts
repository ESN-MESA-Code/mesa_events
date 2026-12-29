// The two SQL files somebody fills in by hand (docs/DEPLOY.md): scripts/drive-series.sql is all or nothing and can be
// run in batches, scripts/drive-retired-ids.sql ends with an error unless every id is there. Local database only.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { SUPABASE_URL, admin, createEvent, hoursFromNow } from "../helpers/local";

/** The database behind the API the tests use: the container on the port next to it. Never another one. */
const dbPort = Number(new URL(SUPABASE_URL).port) + 1;
const container = spawnSync("docker", ["ps", "--filter", `publish=${dbPort}`, "--format", "{{.Names}}"], { encoding: "utf8" }).stdout.trim();
if (!/^supabase_db_[\w-]+$/.test(container)) throw new Error(`No local database on port ${dbPort}`);
const psql = (sql: string) => {
  const r = spawnSync("docker", ["exec", "-i", container, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", "-f", "-"], { input: sql, encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout.trim(), error: r.stderr };
};
const tag = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
const root = `scriptroot-${tag}`;
const folder = (n: string | number) => `scriptfolder-${tag}-${n}`;
const NAMES = ["Network Events", "Internal Events", "Weekend Trips", "Hikes", "Day Trips", "Local Events"];
const six = Object.fromEntries(NAMES.map((n, i) => [n, folder(`c${i}`)]));
const fill = (o: { root?: string; categories?: object; list?: object[]; expected?: number; photosRoot?: string; photos?: object }) =>
  readFileSync("scripts/drive-series.sql", "utf8")
    .replace("root constant text := ''", `root constant text := '${o.root ?? root}'`)
    .replace("categories constant jsonb := '{}'", `categories constant jsonb := '${JSON.stringify(o.categories ?? {})}'`)
    .replace("photos_root constant text := ''", `photos_root constant text := '${o.photosRoot ?? ""}'`)
    .replace("photos constant jsonb := '{}'", `photos constant jsonb := '${JSON.stringify(o.photos ?? {})}'`)
    .replace("list constant jsonb := '[]'", `list constant jsonb := '${JSON.stringify(o.list ?? [])}'`)
    .replace("expected constant int := 0", `expected constant int := ${o.expected ?? o.list?.length ?? 0}`);
const one = (name: string, id: string, category = "Weekend Trips") => ({ category, name: `${name} ${tag}`, folder_id: id });
const known = async () => ({
  categories: (await admin.from("drive_containers").select("path, folder_id").eq("root_id", root).order("path")).data!,
  series: (await admin.from("drive_series").select("category, name, folder_choice").like("name", `% ${tag}`).order("name")).data!,
});

afterAll(async () => {
  await admin.from("drive_containers").delete().in("root_id", [root, `${root}-photos`]);
  await admin.from("event_formats").delete().like("name", `% ${tag}`);
  await admin.from("drive_series").delete().like("name", `% ${tag}`);
});

describe("scripts/drive-series.sql", () => {
  it("as it is, or filled in wrongly: an error, nothing stored", async () => {
    const cases: Array<[string, RegExp]> = [
      [readFileSync("scripts/drive-series.sql", "utf8"), /id of the drive is missing/],
      [fill({ list: [one("Berlin", folder(1))] }), /categories are not set up/],
      [fill({ categories: { ...six, Hikes: undefined } }), /six categories/],
      [fill({ categories: { ...six, Hikes: null } }), /six categories/],
      [fill({ categories: { ...six, Hikes: six["Day Trips"] } }), /six categories/],
      [fill({ categories: { ...six, Hikes: undefined, Parties: folder(9) } }), /six categories/],
      [fill({ categories: six, list: [one("Berlin", folder(1))], expected: 2 }), /1 series filled in, expected 2/],
      [fill({ categories: six, list: [one("Berlin", folder(1)), { category: "Hikes", name: "x" }] }), /without category, name or folder id/],
      [fill({ categories: six, list: [one("Berlin", folder(1)), one("Berlin", folder(1))] }), /in the list twice/],
      [fill({ categories: six, list: [one("Berlin", folder(1)), one("Hamburg", folder(1))] }), /drive_series_folder_idx/],
      [fill({ categories: six, list: [one("Berlin", folder(1), "Parties")] }), /drive_series_category_check/],
    ];
    for (const [sql, why] of cases) {
      const r = psql(sql);
      expect(r.ok, String(why)).toBe(false);
      expect(r.error).toMatch(why);
      expect(await known()).toEqual({ categories: [], series: [] });
    }
  });

  it("in batches: the categories first, then more series; the same again changes nothing, another folder is refused", async () => {
    expect(psql(fill({ categories: six }))).toMatchObject({ ok: true });
    expect((await known()).categories).toHaveLength(6);
    expect(psql(fill({ list: [one("Berlin", folder(1))] }))).toMatchObject({ ok: true });
    expect(psql(fill({ categories: six, list: [one("Berlin", folder(1)), one("Hamburg", folder(2))] }))).toMatchObject({ ok: true });
    const now = await known();
    expect(now.series.map((s) => s.folder_choice)).toEqual([folder(1), folder(2)]);
    expect(psql(fill({ list: [one("Vienna", folder(3)), one("Berlin", folder(4))] })).error).toMatch(/another folder already/);
    expect(psql(fill({ categories: { ...six, Hikes: folder(8) } })).error).toMatch(/category has another folder/);
    expect(await known()).toEqual(now);
  });
});

describe("scripts/drive-series.sql: the series of the app", () => {
  const birthday = "Somebody's birthday";
  const list = [{ ...one("Prague", folder(20)), type: "Weekend Trip" }, { ...one("Königssee", folder(21), "Day Trips"), type: "Culture" }, one(birthday, folder(22), "Internal Events")];
  const quoted = list.map((x) => ({ ...x, name: x.name.replace("'", "''") }));
  const sql = (joined: object = {}, apart = [`Somebody''s birthday ${tag}`]) =>
    fill({ categories: six, list: quoted }).replace("apart constant text[] := '{}'", `apart constant text[] := array[${apart.map((a) => `'${a}'`).join()}]::text[]`).replace("joined constant jsonb := '{}'", `joined constant jsonb := '${JSON.stringify(joined)}'`);
  const check = () => psql(readFileSync("scripts/drive-series-check.sql", "utf8").replace("'[]'::jsonb", `'${JSON.stringify(quoted.map(({ category, name }) => ({ category, name })))}'::jsonb`));
  /** What an import must leave as it is: the queue, whole. */
  const queue = () => psql("select count(*), coalesce(max(id::text), ''), md5(coalesce(string_agg(j::text, '|' order by j.id::text), '')) from public.jobs j;").out;

  it("one of the same name stops it until a person says it is the same; then its runs ahead get the place, and no job is queued", async () => {
    const { data: known } = await admin.from("event_formats").insert([{ name: `prague ${tag}`, helpers_needed: 7, active: false }, { name: `Weekend in Prague ${tag}`, helpers_needed: 2, active: true }]).select("id, name");
    const [same, similar] = known!;
    const mk = (title: string, over: object) => createEvent({ title: `${title} ${tag}`, starts_at: "2097-02-10T18:00:00Z", ...over });
    const events = {
      ahead: await mk("Ahead", {}),
      past: await mk("Past", { starts_at: "2025-02-10T18:00:00Z", status: "completed" }),
      lately: await mk("Lately", { starts_at: hoursFromNow(-48), status: "completed" }),
      running: await mk("Running", { starts_at: hoursFromNow(-1) }),
      cancelled: await mk("Cancelled", { status: "cancelled" }),
      imported: await mk("Imported", {}),
    };
    const ids = Object.values(events).map((e) => e.id);
    try {
      expect((await admin.from("events").update({ source: "bot_archive" }).eq("id", events.imported.id)).error).toBeNull();
      expect((await admin.from("events").update({ format_id: same!.id }).in("id", ids)).error).toBeNull();
      const before = queue();
      // The look before: both names, and the one event it is about.
      const looked = check();
      expect(looked.error).toBe("");
      const rows = looked.out.split("\n").filter((l) => l.includes(tag));
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatch(new RegExp(`^${same!.id}\\|prague ${tag}\\|Weekend Trips / Prague ${tag}\\|t\\|6\\|${events.ahead.id} Ahead ${tag}$`));
      expect(rows[1]).toContain(`${similar!.id}|Weekend in Prague ${tag}|Weekend Trips / Prague ${tag}|f|0|`);

      const place = `Weekend Trips / Prague ${tag}`;
      const count = async () => (await admin.from("event_formats").select("id").like("name", `% ${tag}`)).data!.length;
      const there = await count();
      expect(psql(sql()).error).toMatch(/has a series "prague .* already: is it the same event/);
      expect(psql(sql({ [same!.id]: place, [similar!.id]: place })).error).toMatch(/joined with two series/);
      expect(psql(sql({ [same!.id]: place, [crypto.randomUUID()]: place })).error).toMatch(/STOP: /);
      expect(psql(sql({ [same!.id]: place, [similar!.id]: `Hikes / Nowhere ${tag}` })).error).toMatch(/joined names a series or a place that is not there/);
      expect([await count(), queue()]).toEqual([there, before]);

      for (let i = 0; i < 2; i++) {
        const r = psql(sql({ [same!.id]: place }));
        expect(r.error).toBe("");
        // The one event that now has a place and no folder.
        expect(r.out.split("\n").filter((l) => l.includes(tag))).toEqual([expect.stringMatching(new RegExp(`^${events.ahead.id}\\|Ahead ${tag}\\|.*\\|${place}$`))]);
      }
      expect(queue()).toBe(before);
      const { data: placed } = await admin.from("event_workspaces").select("event_id").in("event_id", ids).not("series_id", "is", null);
      expect(placed!.map((w) => w.event_id)).toEqual([events.ahead.id]);

      const { data: now } = await admin.from("event_formats").select("id, name, type, active, helpers_needed, drive_series(category, name)").like("name", `% ${tag}`).order("name");
      const mine = now!.filter((f) => !/^(Berlin|Hamburg) /.test(f.name));
      expect(mine.map((f) => [f.name.replace(` ${tag}`, ""), f.type, f.active, f.helpers_needed, (f.drive_series as { category: string } | null)?.category ?? null])).toEqual([
        ["Königssee", "day_trip", true, 2, "Day Trips"],
        ["prague", "standard", true, 7, "Weekend Trips"],
        ["Weekend in Prague", "standard", true, 2, null],
      ]);
      const { data: types } = await admin.from("event_formats").select("album_type").in("id", mine.map((f) => f.id)).order("name");
      expect(types!.map((f) => f.album_type)).toEqual(["Culture", "Weekend Trip", null]);
      expect(mine[1]!.id).toBe(same!.id);
    } finally {
      await admin.from("events").delete().in("id", ids);
    }
  });
});

it("scripts/drive-series.sql: the places in the photo drive, by id; the hand-kept area, a semester without its area or a second folder are refused", async () => {
  const photosRoot = `${root}-photos`;
  const places = { "Public Events": folder("p"), "Public Events/2026 WiSe": folder("pw") };
  const stored = async () => (await admin.from("drive_containers").select("path, folder_id").eq("root_id", photosRoot).order("path")).data!;
  const wrong: Array<[object, RegExp]> = [
    [{ ...places, "Network Events": folder("n") }, /that is none/],
    [{ ...places, "Internal Events": folder("p") }, /that is none/],
    [{ ...places, "Internal Events": null }, /that is none/],
    [{ "Public Events/WiSe_26-27": folder("x") }, /that is none/],
    [{ "Internal Events/2026 WiSe": folder("iw") }, /without its area/],
  ];
  for (const [photos, why] of wrong) {
    expect(psql(fill({ categories: six, photosRoot, photos })).error).toMatch(why);
    expect(await stored()).toEqual([]);
  }
  for (let i = 0; i < 2; i++) expect(psql(fill({ categories: six, photosRoot, photos: places }))).toMatchObject({ ok: true });
  expect(await stored()).toHaveLength(2);
  expect(psql(fill({ categories: six, photosRoot, photos: { ...places, "Public Events/2026 WiSe": folder("other") } })).error).toMatch(/has another folder already/);
  expect(await stored()).toHaveLength(2);
});

it("scripts/drive-retired-ids.sql: short, twice, or an empty (null) entry is an error; all of them is an answer", () => {
  const file = readFileSync("scripts/drive-retired-ids.sql", "utf8");
  const ids = Array.from({ length: 23 }, (_, i) => folder(`old-${i}`));
  const run = (list: unknown[]) => psql(file.replace("'[]'::jsonb", `'${JSON.stringify(list)}'::jsonb`));
  for (const list of [[], ids.slice(1), [...ids.slice(1), ids[1]], [...ids.slice(1), null], [...ids, null], [...ids.slice(1), ""]]) expect(run(list).error, String(list.length)).toMatch(/STOP: .* expected 23/);
  expect(run([...ids.slice(1), null]).error).toMatch(/empty \(null\) entry/);
  expect(run(ids)).toMatchObject({ ok: true, out: "23|||" });
});
