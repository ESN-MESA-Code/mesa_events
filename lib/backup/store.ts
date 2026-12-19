// Where backups go (round 2026-12-19): Google Drive (the backup folder,
// BACKUP_DRIVE_FOLDER_ID – MESA's Workspace has unlimited storage) and/or a
// folder on the server's disk (BACKUP_LOCAL_DIR), and a memory store for
// tests. Drive turns CSV into Google Sheets and HTML into Google Docs on
// upload, so the readable files open as Sheets and Docs. Server only.
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { accessToken, type Fetch, type ServiceAccount } from "@/lib/google/serviceAccount";
import { driveFolderUrl } from "@/lib/photos";

/** What a file becomes where the store can convert it: a Google Sheet or Doc. */
export type Convert = "sheet" | "doc" | null;

export interface BackupStore {
  /** "drive" or "local" (for the log). */
  kind: string;
  /** The folder at `path` below the backup root, created when missing. */
  folder(path: string[]): Promise<{ id: string; url: string | null }>;
  /** Writes a file into the folder; one of the same name is replaced (the "Current" folder). */
  put(folderId: string, name: string, content: string, mimeType: string, convert?: Convert): Promise<void>;
  /** The dated folders directly below the root (name "2026-12-19"). */
  datedFolders(): Promise<Array<{ id: string; name: string }>>;
  /** Removes a folder and what is in it (Drive: to the bin, where it stays 30 days). */
  remove(folderId: string): Promise<void>;
}

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FOLDER = "application/vnd.google-apps.folder";
const ALL_DRIVES = "supportsAllDrives=true&includeItemsFromAllDrives=true";
const GOOGLE_TYPES: Record<Exclude<Convert, null>, string> = {
  sheet: "application/vnd.google-apps.spreadsheet",
  doc: "application/vnd.google-apps.document",
};
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const DATED = /^\d{4}-\d{2}-\d{2}$/;

export class DriveBackupStore implements BackupStore {
  kind = "drive";
  constructor(
    private sa: ServiceAccount,
    private rootId: string,
    private subject?: string,
    private fetchFn: Fetch = fetch
  ) {}

  private async headers(extra: Record<string, string> = {}) {
    return { Authorization: `Bearer ${await accessToken(this.sa, ["https://www.googleapis.com/auth/drive"], this.subject, this.fetchFn)}`, ...extra };
  }

  private async find(parent: string, name: string, folderOnly: boolean): Promise<string | null> {
    const query = `name = '${q(name)}' and '${q(parent)}' in parents and trashed = false${folderOnly ? ` and mimeType = '${FOLDER}'` : ""}`;
    const res = await this.fetchFn(`${API}/files?q=${encodeURIComponent(query)}&fields=files(id)&pageSize=10&${ALL_DRIVES}`, { headers: await this.headers() });
    if (!res.ok) throw new Error(`Drive search failed (${res.status}): ${await res.text()}`);
    return ((await res.json()) as { files: Array<{ id: string }> }).files[0]?.id ?? null;
  }

  async folder(path: string[]) {
    let id = this.rootId;
    for (const name of path) {
      const found = await this.find(id, name, true);
      if (found) {
        id = found;
        continue;
      }
      const res = await this.fetchFn(`${API}/files?supportsAllDrives=true&fields=id`, {
        method: "POST",
        headers: await this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name, mimeType: FOLDER, parents: [id] }),
      });
      if (!res.ok) throw new Error(`Creating the Drive folder ${name} failed (${res.status}): ${await res.text()}`);
      id = ((await res.json()) as { id: string }).id;
    }
    return { id, url: driveFolderUrl(id) };
  }

  async put(folderId: string, name: string, content: string, mimeType: string, convert: Convert = null) {
    const existing = await this.find(folderId, name, false);
    const meta = existing ? { name } : { name, parents: [folderId], ...(convert ? { mimeType: GOOGLE_TYPES[convert] } : {}) };
    const boundary = `mesa-${crypto.randomUUID()}`;
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mimeType}; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
    const url = existing ? `${UPLOAD}/files/${encodeURIComponent(existing)}?uploadType=multipart&supportsAllDrives=true` : `${UPLOAD}/files?uploadType=multipart&supportsAllDrives=true`;
    const res = await this.fetchFn(url, { method: existing ? "PATCH" : "POST", headers: await this.headers({ "Content-Type": `multipart/related; boundary=${boundary}` }), body });
    if (!res.ok) throw new Error(`Uploading ${name} to Drive failed (${res.status}): ${await res.text()}`);
  }

  async datedFolders() {
    const out: Array<{ id: string; name: string }> = [];
    let pageToken: string | undefined;
    do {
      const query = `'${q(this.rootId)}' in parents and trashed = false and mimeType = '${FOLDER}'`;
      const res = await this.fetchFn(`${API}/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(id,name)&pageSize=1000&${ALL_DRIVES}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, {
        headers: await this.headers(),
      });
      if (!res.ok) throw new Error(`Listing the backup folder failed (${res.status}): ${await res.text()}`);
      const page = (await res.json()) as { nextPageToken?: string; files: Array<{ id: string; name: string }> };
      out.push(...page.files.filter((f) => DATED.test(f.name)));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return out;
  }

  async remove(folderId: string) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(folderId)}?supportsAllDrives=true`, {
      method: "PATCH",
      headers: await this.headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ trashed: true }),
    });
    if (!res.ok) throw new Error(`Removing an old backup failed (${res.status}): ${await res.text()}`);
  }
}

/** Plain files on the server (no conversion: CSV and HTML stay as they are). */
export class LocalBackupStore implements BackupStore {
  kind = "local";
  constructor(private root: string) {}
  async folder(path: string[]) {
    const dir = join(this.root, ...path);
    await mkdir(dir, { recursive: true });
    return { id: dir, url: null };
  }
  async put(folderId: string, name: string, content: string, _mimeType: string, convert: Convert = null) {
    const file = convert === "sheet" && !name.endsWith(".csv") ? `${name}.csv` : convert === "doc" && !name.endsWith(".html") ? `${name}.html` : name;
    await writeFile(join(folderId, file.replace(/[/\\]/g, "-")), content, "utf8");
  }
  async datedFolders() {
    await mkdir(this.root, { recursive: true });
    return (await readdir(this.root, { withFileTypes: true })).filter((e) => e.isDirectory() && DATED.test(e.name)).map((e) => ({ id: join(this.root, e.name), name: e.name }));
  }
  async remove(folderId: string) {
    await rm(folderId, { recursive: true, force: true });
  }
}

/** For tests: everything in a map. */
export class MemoryBackupStore implements BackupStore {
  kind = "memory";
  files = new Map<string, { content: string; mimeType: string; convert: Convert }>();
  folders = new Set<string>();
  async folder(path: string[]) {
    const id = path.join("/");
    path.forEach((_, i) => this.folders.add(path.slice(0, i + 1).join("/")));
    return { id, url: null };
  }
  async put(folderId: string, name: string, content: string, mimeType: string, convert: Convert = null) {
    this.files.set(`${folderId}/${name}`, { content, mimeType, convert });
  }
  async datedFolders() {
    return [...this.folders].filter((f) => DATED.test(f)).map((f) => ({ id: f, name: f }));
  }
  async remove(folderId: string) {
    this.folders.delete(folderId);
    for (const k of [...this.files.keys()]) if (k.startsWith(`${folderId}/`)) this.files.delete(k);
  }
}

/**
 * Which backups to delete: dated folders older than `keepDays`, except the
 * first backup of each month, which is kept for `keepMonths` months.
 */
export function backupsToRemove(names: string[], today: string, keepDays = 30, keepMonths = 12): string[] {
  const t = Date.parse(`${today}T00:00:00Z`);
  const dayAge = (n: string) => (t - Date.parse(`${n}T00:00:00Z`)) / 86_400_000;
  const firstOfMonth = new Map<string, string>();
  for (const n of [...names].sort()) if (!firstOfMonth.has(n.slice(0, 7))) firstOfMonth.set(n.slice(0, 7), n);
  const monthAge = (n: string) => (Number(today.slice(0, 4)) - Number(n.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(n.slice(5, 7));
  return names.filter((n) => {
    if (dayAge(n) <= keepDays) return false;
    if (firstOfMonth.get(n.slice(0, 7)) === n && monthAge(n) <= keepMonths) return false;
    return true;
  });
}
