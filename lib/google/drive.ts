// Google Drive client (REST, fetch-based) for the event photo folders and the
// event workspaces (one client per shared drive), used
// only when a service account is configured (GOOGLE_MODE=real). The team
// uploads photos straight into the folders (as with the description bot);
// the platform only creates the folders below DRIVE_PHOTOS_FOLDER_ID (a
// shared drive the members can open) and counts the files in them. Finding
// an existing folder by name before creating one makes retries safe.
import { accessToken, type Fetch, type ServiceAccount } from "@/lib/google/serviceAccount";
import { DRIVE_SHORTCUT_MIME, GOOGLE_DOC_MIME, type DriveClient, type DriveFile } from "@/lib/google/types";
import { driveFolderUrl } from "@/lib/photos";

const API = "https://www.googleapis.com/drive/v3";
// Full Drive scope: the files to count are uploaded by members, which the
// narrower drive.file scope (files the app created) would not see. The
// service account (or GOOGLE_DRIVE_SUBJECT) needs access to the shared drive.
export const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive"];
const FOLDER = "application/vnd.google-apps.folder";
const ALL_DRIVES = "supportsAllDrives=true&includeItemsFromAllDrives=true";
/** How deep subfolders are counted (e.g. "Videos" inside the event folder). */
const MAX_DEPTH = 3;

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

export class GoogleDriveClient implements DriveClient {
  constructor(
    private sa: ServiceAccount,
    private rootFolderId: string,
    private subject?: string,
    private fetchFn: Fetch = fetch
  ) {}

  private async token() {
    return accessToken(this.sa, DRIVE_SCOPES, this.subject, this.fetchFn);
  }

  private async list(query: string, pageToken?: string) {
    const url = `${API}/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(id,mimeType)&pageSize=1000&${ALL_DRIVES}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const res = await this.fetchFn(url, { headers: { Authorization: `Bearer ${await this.token()}` } });
    if (!res.ok) throw new Error(`Drive search failed (${res.status}): ${await res.text()}`);
    return (await res.json()) as { nextPageToken?: string; files: Array<{ id: string; mimeType: string }> };
  }

  private async child(parent: string, name: string) {
    const { files } = await this.list(`name = '${q(name)}' and '${q(parent)}' in parents and mimeType = '${FOLDER}' and trashed = false`);
    if (files[0]) return files[0].id;
    const res = await this.fetchFn(`${API}/files?supportsAllDrives=true&fields=id`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }),
    });
    if (!res.ok) throw new Error(`Creating Drive folder failed (${res.status}): ${await res.text()}`);
    return ((await res.json()) as { id: string }).id;
  }

  async ensureChild(parentId: string, name: string) {
    const id = await this.child(parentId, name);
    return { id, url: driveFolderUrl(id) };
  }

  async listFiles(folderId: string): Promise<DriveFile[]> {
    const out: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const url = `${API}/files?q=${encodeURIComponent(`'${q(folderId)}' in parents and trashed = false`)}&fields=nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime,shortcutDetails)&orderBy=folder,name&pageSize=1000&${ALL_DRIVES}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      const res = await this.fetchFn(url, { headers: { Authorization: `Bearer ${await this.token()}` } });
      if (!res.ok) throw new Error(`Drive list failed (${res.status}): ${await res.text()}`);
      const page = (await res.json()) as {
        nextPageToken?: string;
        files: Array<{ id: string; name: string; mimeType: string; webViewLink?: string; modifiedTime?: string; shortcutDetails?: { targetId?: string; targetMimeType?: string } }>;
      };
      for (const f of page.files) {
        // A shortcut to a folder (the photos) opens the folder itself.
        const target = f.mimeType === DRIVE_SHORTCUT_MIME && f.shortcutDetails?.targetMimeType === FOLDER ? f.shortcutDetails.targetId : undefined;
        const url = target ? driveFolderUrl(target) : (f.webViewLink ?? (f.mimeType === FOLDER ? driveFolderUrl(f.id) : `https://drive.google.com/file/d/${f.id}/view`));
        out.push({ id: f.id, name: f.name, mimeType: f.mimeType, url, folder: f.mimeType === FOLDER, modifiedAt: f.modifiedTime ?? null });
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    return out;
  }

  async upsertDoc(folderId: string, name: string, html: string) {
    const { files } = await this.list(`name = '${q(name)}' and '${q(folderId)}' in parents and mimeType = '${GOOGLE_DOC_MIME}' and trashed = false`);
    const existing = files[0]?.id;
    // The app's exports are read-only in Drive (content restriction): unlocked for the write, locked again after it.
    if (existing) await this.lock(existing, false);
    // A multipart upload of HTML that Drive converts into a Google Doc (create), or replaces the Doc's content (update).
    const boundary = `mesa${crypto.randomUUID().replace(/-/g, "")}`;
    const meta = existing ? {} : { name, mimeType: GOOGLE_DOC_MIME, parents: [folderId] };
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${html}\r\n--${boundary}--`;
    const url = existing
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing)}?uploadType=multipart&supportsAllDrives=true&fields=id`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id`;
    const res = await this.fetchFn(url, {
      method: existing ? "PATCH" : "POST",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    if (!res.ok) throw new Error(`Writing the Doc "${name}" failed (${res.status}): ${await res.text()}`);
    const id = ((await res.json()) as { id: string }).id;
    await this.lock(id, true);
    return { id, url: `https://docs.google.com/document/d/${id}/edit` };
  }

  /** Locks a file against edits ("This file is generated by the MESA app") or unlocks it. */
  private async lock(fileId: string, readOnly: boolean) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ contentRestrictions: [readOnly ? { readOnly: true, reason: "Made by the MESA events app – change it in the app; it is exported again." } : { readOnly: false }] }),
    });
    if (!res.ok) throw new Error(`${readOnly ? "Locking" : "Unlocking"} a Doc failed (${res.status}): ${await res.text()}`);
  }

  async copyFile(fileId: string, folderId: string) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(fileId)}/copy?supportsAllDrives=true&fields=id,webViewLink`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ parents: [folderId] }),
    });
    if (!res.ok) throw new Error(`Copying a file failed (${res.status}): ${await res.text()}`);
    const f = (await res.json()) as { id: string; webViewLink?: string };
    return { id: f.id, url: f.webViewLink ?? `https://drive.google.com/file/d/${f.id}/view` };
  }

  async ensureShortcut(folderId: string, name: string, targetId: string) {
    const url = `${API}/files?q=${encodeURIComponent(`name = '${q(name)}' and '${q(folderId)}' in parents and mimeType = '${DRIVE_SHORTCUT_MIME}' and trashed = false`)}&fields=files(id,webViewLink,shortcutDetails)&${ALL_DRIVES}`;
    const res = await this.fetchFn(url, { headers: { Authorization: `Bearer ${await this.token()}` } });
    if (!res.ok) throw new Error(`Drive search failed (${res.status}): ${await res.text()}`);
    const { files } = (await res.json()) as { files: Array<{ id: string; webViewLink?: string; shortcutDetails?: { targetId?: string } }> };
    const same = files.find((f) => f.shortcutDetails?.targetId === targetId);
    if (same) return { id: same.id, url: driveFolderUrl(targetId) };
    // A shortcut's target cannot be changed: one pointing elsewhere goes to the bin.
    for (const f of files) {
      const del = await this.fetchFn(`${API}/files/${encodeURIComponent(f.id)}?supportsAllDrives=true`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ trashed: true }),
      });
      if (!del.ok) throw new Error(`Removing an old shortcut failed (${del.status}): ${await del.text()}`);
    }
    const created = await this.fetchFn(`${API}/files?supportsAllDrives=true&fields=id`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: DRIVE_SHORTCUT_MIME, parents: [folderId], shortcutDetails: { targetId } }),
    });
    if (!created.ok) throw new Error(`Creating the shortcut "${name}" failed (${created.status}): ${await created.text()}`);
    return { id: ((await created.json()) as { id: string }).id, url: driveFolderUrl(targetId) };
  }

  async ensureFolder(path: string[]) {
    let id = this.rootFolderId;
    for (const name of path) id = await this.child(id, name);
    return { id, url: driveFolderUrl(id) };
  }

  async folderExists(folderId: string) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(folderId)}?fields=trashed&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${await this.token()}` } });
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`Drive folder not readable (${res.status}): ${await res.text()}`);
    return ((await res.json()) as { trashed?: boolean }).trashed !== true;
  }

  async fileInfo(fileId: string) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(fileId)}?fields=mimeType,size,name&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${await this.token()}` } });
    if (!res.ok) throw new Error(`Drive file not readable (${res.status})`);
    const f = (await res.json()) as { mimeType: string; size?: string; name: string };
    return { mimeType: f.mimeType, size: Number(f.size ?? 0), name: f.name };
  }

  async download(fileId: string) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${await this.token()}` } });
    if (!res.ok) throw new Error(`Drive download failed (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  }

  async countFiles(folderId: string, depth = 0): Promise<number> {
    let n = 0;
    let pageToken: string | undefined;
    do {
      const page = await this.list(`'${q(folderId)}' in parents and trashed = false`, pageToken);
      for (const f of page.files) {
        if (f.mimeType !== FOLDER) n++;
        else if (depth + 1 < MAX_DEPTH) n += await this.countFiles(f.id, depth + 1);
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    return n;
  }
}
