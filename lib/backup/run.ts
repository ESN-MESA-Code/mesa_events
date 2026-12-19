// One backup (round 2026-12-19): every table read with the service role,
// written to each store as
//   <date>/database.json          – the whole database (restore)
//   <date>/Tables (CSV)/<t>.csv   – every table
//   <date>/Readable/…             – Google Sheets and a Doc (lib/backup/readable.ts)
//   <date>/Read me                – what is where, how to restore
//   Current/…                     – the readable files again, replaced each night
// and old dated folders pruned (30 days, the first of each month for a year).
// A store that fails does not stop the others; the run is logged in
// public.backup_runs. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { berlinDate } from "@/lib/dates";
import { descriptionsDocument, readableSheets, readmeDocument, toCsv, type Dump } from "@/lib/backup/readable";
import { backupsToRemove, type BackupStore } from "@/lib/backup/store";

export interface BackupResult {
  date: string;
  tables: number;
  rows: number;
  files: number;
  stores: Array<{ kind: string; ok: boolean; url: string | null; removed: number; error?: string }>;
}

/** Every backed-up table (public.backup_tables()), and the sign-in accounts. */
export async function readDump(admin: SupabaseClient<Database>): Promise<{ dump: Dump; authUsers: unknown[] }> {
  const { data: names, error } = await admin.rpc("backup_tables");
  if (error) throw new Error(`Listing tables failed: ${error.message}`);
  const dump: Dump = {};
  for (const name of (names ?? []) as string[]) {
    const { data, error: e } = await admin.rpc("backup_table", { name });
    if (e) throw new Error(`Reading ${name} failed: ${e.message}`);
    dump[name] = (data ?? []) as Dump[string];
  }
  const { data: users, error: ue } = await admin.rpc("backup_auth_users");
  if (ue) throw new Error(`Reading the sign-in accounts failed: ${ue.message}`);
  return { dump, authUsers: (users ?? []) as unknown[] };
}

async function writeTo(store: BackupStore, date: string, dump: Dump, authUsers: unknown[], now: Date): Promise<{ url: string | null; files: number }> {
  let files = 0;
  const put = async (folder: string, name: string, content: string, mime: string, convert: "sheet" | "doc" | null = null) => {
    await store.put(folder, name, content, mime, convert);
    files++;
  };
  const day = await store.folder([date]);
  const tables = Object.keys(dump).sort();
  await put(day.id, "Read me", readmeDocument(date, tables.map((t) => ({ name: t, rows: dump[t].length }))), "text/html", "doc");
  await put(day.id, "database.json", JSON.stringify({ format: "mesa-events-backup/1", created_at: now.toISOString(), auth_users: authUsers, tables: dump }), "application/json");
  const csv = await store.folder([date, "Tables (CSV)"]);
  for (const t of tables) await put(csv.id, `${t}.csv`, toCsv(dump[t]), "text/csv");
  const readable = async (folderPath: string[]) => {
    const f = await store.folder(folderPath);
    for (const s of readableSheets(dump)) await put(f.id, s.name, toCsv(s.rows, s.columns), "text/csv", "sheet");
    await put(f.id, "Event descriptions", descriptionsDocument(dump, "Event descriptions"), "text/html", "doc");
    return f;
  };
  await readable([date, "Readable"]);
  // The same readable files under fixed names: links to them keep working.
  const current = await readable(["Current"]);
  await put(current.id, "Read me", readmeDocument(`${date} (always the latest)`, tables.map((t) => ({ name: t, rows: dump[t].length }))), "text/html", "doc");
  return { url: day.url, files };
}

export async function runBackup(admin: SupabaseClient<Database>, stores: BackupStore[], now = new Date()): Promise<BackupResult> {
  const date = berlinDate(now.toISOString());
  const { data: run } = await admin.from("backup_runs").insert({ targets: stores.map((s) => s.kind) }).select("id").single();
  try {
    const { dump, authUsers } = await readDump(admin);
    const result: BackupResult = { date, tables: Object.keys(dump).length, rows: Object.values(dump).reduce((s, r) => s + r.length, 0), files: 0, stores: [] };
    for (const store of stores) {
      try {
        const { url, files } = await writeTo(store, date, dump, authUsers, now);
        const old = await store.datedFolders();
        const drop = new Set(backupsToRemove(old.map((f) => f.name), date));
        for (const f of old) if (drop.has(f.name)) await store.remove(f.id);
        result.files += files;
        result.stores.push({ kind: store.kind, ok: true, url, removed: drop.size });
      } catch (err) {
        result.stores.push({ kind: store.kind, ok: false, url: null, removed: 0, error: err instanceof Error ? err.message : String(err) });
      }
    }
    const failed = result.stores.filter((s) => !s.ok);
    if (run)
      await admin
        .from("backup_runs")
        .update({
          finished_at: new Date().toISOString(),
          status: failed.length === stores.length ? "failed" : "done",
          folder_url: result.stores.find((s) => s.url)?.url ?? null,
          tables: result.tables,
          rows_total: result.rows,
          files: result.files,
          error: failed.length ? failed.map((f) => `${f.kind}: ${f.error}`).join(" · ").slice(0, 2000) : null,
        })
        .eq("id", run.id);
    if (failed.length === stores.length) throw new Error(`Every backup target failed: ${failed.map((f) => `${f.kind}: ${f.error}`).join(" · ")}`);
    return result;
  } catch (err) {
    if (run) await admin.from("backup_runs").update({ finished_at: new Date().toISOString(), status: "failed", error: (err instanceof Error ? err.message : String(err)).slice(0, 2000) }).eq("id", run.id).eq("status", "running");
    throw err;
  }
}
