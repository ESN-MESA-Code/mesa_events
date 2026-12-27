// The release step of 20261227000100_drive_identity.sql (docs/DEPLOY.md, "Releases that change the Drive jobs"):
// the real migration, run the way a deploy runs it, on a throw-away database with every migration before it.
// `npm run test:migration` – needs Docker; its own containers and ports, removed again at the end.
import { execFile, spawnSync } from "node:child_process";
import { cpSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { throwawayDatabase } from "../../scripts/throwaway-db.mjs";

const MIGRATION = "20261227000100_drive_identity.sql";
const source = join(__dirname, "../../supabase");
const db = throwawayDatabase({ name: "mig", ports: "56", before: MIGRATION });
const { cli, container } = db;
const target = join(db.dir, "supabase/migrations", MIGRATION);

const PSQL = ["exec", "-i", container, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"];
const psql = (sql: string) => {
  const r = spawnSync("docker", [...PSQL, "-f", "-"], { input: sql, encoding: "utf8" });
  return { ok: r.status === 0, out: r.stdout.trim(), error: r.stderr };
};
const must = (sql: string) => {
  const r = psql(sql);
  if (!r.ok) throw new Error(r.error);
  return r.out;
};
/** A second session, at the same time. */
const session = (sql: string) => new Promise<void>((done, fail) => void execFile("docker", [...PSQL, "-c", sql], (e) => (e ? fail(e) : done())));
/** Structure, data and the list of migrations. */
const everything = () => {
  const r = spawnSync("docker", ["exec", container, "pg_dump", "-U", "postgres", "-n", "public", "-n", "private", "-n", "supabase_migrations", "postgres"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status) throw new Error(r.stderr);
  return r.stdout.replace(/^\\(un)?restrict .*$/gm, "");
};

beforeAll(() => {
  // Without the seed: it says "development".
  db.start();
  cpSync(join(source, "migrations", MIGRATION), target);
}, 600_000);
afterAll(() => db.remove(), 120_000);

const URL: [string, string] = ["job_runner_url", "https://app.example/api/jobs/run"];
const PAUSED: [string, string] = ["job_runner_url_paused", URL[1]];
interface State {
  config?: Array<[string, string]>;
  data?: boolean;
  running?: boolean;
}
const setUp = ({ config = [], data = true, running = false }: State) =>
  [
    "delete from private.config where key in ('environment', 'job_runner_url', 'job_runner_url_paused');",
    ...config.map(([k, v]) => `insert into private.config (key, value) values ('${k}', '${v}');`),
    "delete from public.events; delete from public.jobs;",
    data ? "insert into public.events (title, starts_at, location) values ('x', now(), 'x'); delete from public.jobs;" : "",
    running ? "insert into public.jobs (kind, payload, idempotency_key, status, locked_at) values ('drive.count_photos', '{}', 'gate', 'running', now());" : "",
  ].join("\n");

describe("the migration refuses, and nothing has changed", () => {
  it.each<[string, State, RegExp]>([
    ["neither address nor mark", {}, /Pause the jobs/],
    ["neither address nor mark, a job running", { running: true }, /still running/],
    ["no events, but a job running", { data: false, running: true }, /still running/],
    ["not paused", { config: [URL] }, /Pause the jobs/],
    ["an address that looks local, but no environment", { config: [["job_runner_url", "http://localhost:3000/api/jobs/run"]] }, /Pause the jobs/],
    ["paused, a job running", { config: [PAUSED], running: true }, /still running/],
    ["the mark and an address", { config: [URL, PAUSED] }, /Pause the jobs/],
    ["an environment it does not know", { config: [["environment", "production"]] }, /Pause the jobs/],
  ])("%s", (_name, state, why) => {
    must(setUp(state));
    const before = everything();
    const r = cli("migration", "up");
    expect(r.ok).toBe(false);
    expect(r.text).toMatch(why);
    expect(everything()).toBe(before);
  });
});

describe("the migration runs", () => {
  // All of it, in a transaction that is undone, so that the next case finds the database of before.
  it.each<[string, State]>([
    ["a database made from empty", { data: false }],
    // Staging and local databases are let through before anything else is looked at, also with a job running.
    ["development, a job running", { config: [["environment", "development"], URL], running: true }],
    ["staging, a job running", { config: [["environment", "staging"], URL], running: true }],
  ])("%s", (_name, state) => {
    const r = psql(`begin;\n${setUp(state)}\n${readFileSync(target, "utf8")}\nselect 'done: ' || (to_regclass('public.drive_copies') is not null);\nrollback;`);
    expect(r.error).not.toMatch(/ERROR/);
    expect(r.out).toContain("done: true");
  });

  // Two events shared their folders until now, and what the version before wrote still names them. Right after the
  // migration, before any job, nobody who reads the events may find an address in dispute; what is needed to decide stays.
  it("folders two events shared: no reader finds their address right after it, whatever was in the rows", () => {
    const [ws, ph, own] = ["disputed-workspace-0000000001", "disputed-album-000000000000001", "own-workspace-00000000000001"];
    const link = (id: string) => `https://drive.google.com/drive/folders/${id}`;
    const shortcut = (name: string, id: string, app: boolean) => ({ id: `s-${name}`, name, mime_type: "application/vnd.google-apps.shortcut", url: link(id), app });
    const files = JSON.stringify([shortcut("Photos", ph, true), shortcut("Our album", ph, false), { id: "plan", name: "Plan", mime_type: "application/pdf", url: "https://drive.google.com/file/d/plan/view", app: false }]);
    // C has a workspace of its own, but shares the album, and its last error names the other two's folder.
    const old = `
      insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) select gen_random_uuid(), n || '@esnmesa.org', '{"provider":"google"}', '{"custom_claims":{"hd":"esnmesa.org"}}' from unnest(array['reader', 'helper', 'comms', 'events']) n;
      insert into public.organiser_acknowledgements (email, version) select n || '@esnmesa.org', public.confidentiality_version() from unnest(array['reader', 'helper', 'comms', 'events']) n;
      insert into public.role_members (email, role) values ('comms@esnmesa.org', 'comms'), ('events@esnmesa.org', 'events');
      delete from public.events;
      insert into public.events (title, starts_at, location, status) select t, now(), 'x', 'confirmed' from unnest(array['A', 'B', 'C']) t;
      insert into public.assignments (event_id, profile_id, role, status) select e.id, p.id, 'helper', 'active' from public.events e, public.profiles p where p.email = 'helper@esnmesa.org';
      insert into public.event_workspaces (event_id, folder_id, folder_url, folder_path, description_doc_id, info_doc_id, files, sync_error)
        select id, case title when 'C' then '${own}' else '${ws}' end, case title when 'C' then '${link(own)}' else '${link(ws)}' end, 'x', 'doc-' || title, 'info-' || title, '${files}', 'Listing ${link(ws)} failed (500)' from public.events
        on conflict (event_id) do update set folder_id = excluded.folder_id, folder_url = excluded.folder_url, description_doc_id = excluded.description_doc_id, info_doc_id = excluded.info_doc_id, files = excluded.files, sync_error = excluded.sync_error;
      insert into public.event_photo_folders (event_id, folder_id, folder_url, folder_path, count_error)
        select id, '${ph}', '${link(ph)}', 'x', 'Reading ${ph} failed (404)' from public.events
        on conflict (event_id) do update set folder_id = excluded.folder_id, folder_url = excluded.folder_url, count_error = excluded.count_error;
      delete from public.jobs;`;
    // Everything a signed-in user may select, by the grants themselves.
    const read = (who: string, label = who) => `
      set local role postgres;
      select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = '${who}@esnmesa.org'), 'email', '${who}@esnmesa.org', 'role', 'authenticated', 'app_metadata', json_build_object('provider', 'google'))::text, true) is null;
      create temp table if not exists asked (q text);
      truncate asked;
      insert into asked select format('select %L || coalesce(jsonb_agg(to_jsonb(x))::text, %L) from (select %s from public.%I) x', '${label} ' || t || ' ', '[]',
        (select string_agg(quote_ident(column_name), ', ') from information_schema.columns c where table_schema = 'public' and table_name = t and has_column_privilege('authenticated', 'public.' || t, column_name, 'select')), t)
        from unnest(array['event_workspaces', 'event_photo_folders']) t;
      grant select on asked to authenticated;
      set local role authenticated;
      select q from asked \\gexec
      reset role;`;
    const r = psql(`begin;\n${setUp({ config: [PAUSED], data: false })}\n${old}\n${read("helper", "before")}\n${readFileSync(target, "utf8")}\n${["reader", "helper", "comms", "events"].map((who) => read(who)).join("\n")}
      select 'kept ' || jsonb_agg(jsonb_build_array(e.title, w.candidate_id, w.folder_id, f.candidate_id) order by e.title)::text from public.events e join public.event_workspaces w on w.event_id = e.id join public.event_photo_folders f on f.event_id = e.id;
      select 'jobs ' || count(*) from public.jobs where status = 'done' or attempts > 0;
      rollback;`);
    expect(r.error).not.toMatch(/ERROR/);
    const line = (start: string) => r.out.split("\n").find((l) => l.startsWith(start)) ?? "";
    // The same question before the migration does find them: it is one that would notice.
    for (const table of ["event_workspaces", "event_photo_folders"]) for (const id of [ph, ...(table === "event_workspaces" ? [ws] : [])]) expect(line(`before ${table}`), table).toContain(id);
    for (const who of ["reader", "helper", "comms", "events"]) {
      const rows = JSON.parse(line(`${who} event_workspaces`).slice(`${who} event_workspaces `.length)) as Array<{ files: Array<{ name: string }>; folder_url: string | null; drive_problem: string | null }>;
      expect(rows, who).toHaveLength(3);
      for (const table of ["event_workspaces", "event_photo_folders"]) for (const id of [ws, ph]) expect(line(`${who} ${table}`), `${who} ${table}`).not.toContain(id);
      // C keeps its own workspace, without the ways to the album.
      expect(rows.filter((x) => x.folder_url === link(own)).map((x) => x.files.map((f) => f.name)), who).toEqual([["Plan"]]);
    }
    for (const who of ["helper", "comms", "events"]) expect(line(`${who} event_photo_folders`).match(/conflict/g), who).toHaveLength(3);
    expect(JSON.parse(line("kept ").slice(5))).toEqual([["A", ws, null, ph], ["B", ws, null, ph], ["C", null, own, ph]]);
    expect(line("jobs ")).toBe("jobs 0");
  });

  it("paused, no job running", () => {
    must(setUp({ config: [PAUSED] }));
    const r = cli("migration", "up");
    expect(r.text).not.toMatch(/ERROR/);
    expect(r.ok).toBe(true);
    expect(must("select to_regclass('public.drive_copies') is not null, (select count(*) from supabase_migrations.schema_migrations where version = '20261227000100')")).toBe("t|1");
  });
});

// Needs two sessions, so it is here and not in tests/db.
describe("the photo folder stops while a job stores the workspace's list", () => {
  const LINK = `'[{"mime_type":"application/vnd.google-apps.shortcut","app":true,"url":"https://drive.google.com/drive/folders/p"},{"mime_type":"x","name":"Plan"}]'`;
  const STOP = "update public.event_photo_folders set drive_problem = 'guests' where event_id = (select id from public.events)";
  const STORE = `select public.store_workspace_files((select id from public.events), 'w', ${LINK})`;
  const fresh = () =>
    must(`delete from public.event_photo_folders; delete from public.event_workspaces;
      insert into public.event_photo_folders (event_id, folder_id, folder_url) select id, 'p', 'https://drive.google.com/drive/folders/p' from public.events;
      insert into public.event_workspaces (event_id, folder_id, photos_folder_id) select id, 'w', 'p' from public.events;`);
  const stored = () => must("select jsonb_array_length(files), files -> 0 ->> 'name' from public.event_workspaces");

  it.each([
    ["the stop first", STOP, STORE],
    ["the list first", STORE, STOP],
  ])("%s: no deadlock, and the link is gone", async (_name, first, second) => {
    fresh();
    const slow = session(`begin; ${first}; select pg_sleep(2); commit;`);
    await new Promise((r) => setTimeout(r, 700));
    const started = Date.now();
    await session(second);
    // It did wait for the other one.
    expect(Date.now() - started).toBeGreaterThan(500);
    await slow;
    expect(stored()).toBe("1|Plan");
  });
});
