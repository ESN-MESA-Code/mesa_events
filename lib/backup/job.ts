// The nightly 'backup.export' job (pg_cron, migration 20261219000800).
// Targets from the environment: Google Drive (BACKUP_DRIVE_FOLDER_ID with
// the service account; never on staging or with fake Google) and a folder
// on the server (BACKUP_LOCAL_DIR). Neither set: skipped, and Admin says so.
import type { JobHandler } from "@/lib/jobs/runner";
import { googleMode } from "@/lib/google";
import { serviceAccountFromEnv } from "@/lib/google/serviceAccount";
import { DriveBackupStore, LocalBackupStore, type BackupStore } from "@/lib/backup/store";
import { runBackup } from "@/lib/backup/run";

export function backupStores(env: Record<string, string | undefined>): BackupStore[] {
  const stores: BackupStore[] = [];
  const sa = serviceAccountFromEnv(env);
  if (env.BACKUP_DRIVE_FOLDER_ID && sa && googleMode(env) === "real") {
    stores.push(new DriveBackupStore(sa, env.BACKUP_DRIVE_FOLDER_ID, env.GOOGLE_DRIVE_SUBJECT || undefined));
  }
  if (env.BACKUP_LOCAL_DIR) stores.push(new LocalBackupStore(env.BACKUP_LOCAL_DIR));
  return stores;
}

export const backupExport: JobHandler = async (_job, deps) => {
  const stores = backupStores(deps.env);
  if (!stores.length) return { skipped: "No backup target (BACKUP_DRIVE_FOLDER_ID or BACKUP_LOCAL_DIR)" };
  const r = await runBackup(deps.admin, stores);
  return { date: r.date, tables: r.tables, rows: r.rows, files: r.files, stores: r.stores.map((s) => ({ kind: s.kind, ok: s.ok, removed: s.removed, ...(s.error ? { error: s.error } : {}) })) };
};
