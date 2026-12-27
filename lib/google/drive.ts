// Google Drive client (REST, fetch-based) for the event photo folders and the
// event workspaces (one client per shared drive), used
// only when a service account is configured (GOOGLE_MODE=real). The team
// uploads photos straight into the folders (as with the description bot);
// the platform only creates the folders below DRIVE_PHOTOS_FOLDER_ID (a
// shared drive the members can open) and counts the files in them.
// Event folders are made with an id reserved beforehand and carry a stamp
// (appProperties), so a retry finds the same one (2026-12-27).
import { accessToken, type Fetch, type ServiceAccount } from "@/lib/google/serviceAccount";
import { DRIVE_SHORTCUT_MIME, DriveAccessError, DriveBusyError, DriveRejectedError, GOOGLE_DOC_MIME, type DriveClient, type DriveFile, type DriveNode, type DriveStamp } from "@/lib/google/types";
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

const NODE_FIELDS = "id,name,mimeType,parents,trashed,appProperties,shortcutDetails,contentRestrictions(readOnly)";
interface RawNode {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  trashed?: boolean;
  appProperties?: Record<string, string>;
  shortcutDetails?: { targetId?: string };
  contentRestrictions?: Array<{ readOnly?: boolean }>;
}
const stampOf = (p?: Record<string, string>): DriveStamp | null => (p?.mesaKind ? { eventId: p.mesaEventId ?? null, kind: p.mesaKind as DriveStamp["kind"], ...(p.mesaSource ? { source: p.mesaSource } : {}) } : null);
const propsOf = (s: DriveStamp) => ({ mesaKind: s.kind, ...(s.eventId ? { mesaEventId: s.eventId } : {}), ...(s.source ? { mesaSource: s.source } : {}) });
const nodeOf = (f: RawNode): DriveNode => ({ id: f.id, name: f.name, mimeType: f.mimeType, parentId: f.parents?.[0] ?? null, trashed: f.trashed === true, stamp: stampOf(f.appProperties), targetId: f.shortcutDetails?.targetId ?? null, ...(f.contentRestrictions?.some((r) => r.readOnly) ? { locked: true } : {}) });

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/**
 * What a failed answer means. "Quota exceeded … Requests per minute" is a 403
 * too, lasts longer than a short pause, and also hits reads right after a
 * write (measured 2026-12-26): wait, never "refused" or "gone". A 5xx or 408
 * leaves open whether Drive did it.
 */
function failure(what: string, status: number, text: string): Error {
  const message = `${what} failed (${status}): ${text}`;
  const storage = /storageQuota|storage quota|FileLimitExceeded/i.test(text);
  if (status === 429 || (status === 403 && !storage && /(rate|daily)[ _]?Limit[ _]?Exceeded|quota ?exceeded|RESOURCE_EXHAUSTED/i.test(text))) return new DriveBusyError(message);
  if (status === 403 && !storage) return new DriveAccessError(message);
  return status >= 400 && status < 500 && status !== 408 ? new DriveRejectedError(message) : new Error(message);
}

export class GoogleDriveClient implements DriveClient {
  constructor(
    private sa: ServiceAccount,
    readonly root: string,
    private subject?: string,
    private fetchFn: Fetch = fetch
  ) {}

  /** Without a token nothing was asked of Drive. */
  private async token() {
    return accessToken(this.sa, DRIVE_SCOPES, this.subject, this.fetchFn).catch((e) => {
      throw new DriveRejectedError(e instanceof Error ? e.message : "No Google token", { cause: e });
    });
  }

  private async list(query: string, pageToken?: string) {
    const url = `${API}/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(id,mimeType)&pageSize=1000&${ALL_DRIVES}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const res = await this.fetchFn(url, { headers: { Authorization: `Bearer ${await this.token()}` } });
    if (!res.ok) throw failure(`Drive search`, res.status, await res.text());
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
    if (!res.ok) throw failure(`Creating Drive folder`, res.status, await res.text());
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
      const url = `${API}/files?q=${encodeURIComponent(`'${q(folderId)}' in parents and trashed = false`)}&fields=nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime,shortcutDetails,appProperties,copyRequiresWriterPermission)&orderBy=folder,name&pageSize=1000&${ALL_DRIVES}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      const res = await this.fetchFn(url, { headers: { Authorization: `Bearer ${await this.token()}` } });
      if (!res.ok) throw failure(`Drive list`, res.status, await res.text());
      const page = (await res.json()) as {
        nextPageToken?: string;
        files: Array<{ id: string; name: string; mimeType: string; webViewLink?: string; modifiedTime?: string; shortcutDetails?: { targetId?: string; targetMimeType?: string }; appProperties?: Record<string, string>; copyRequiresWriterPermission?: boolean }>;
      };
      for (const f of page.files) {
        // A shortcut to a folder (the photos) opens the folder itself.
        const target = f.mimeType === DRIVE_SHORTCUT_MIME && f.shortcutDetails?.targetMimeType === FOLDER ? f.shortcutDetails.targetId : undefined;
        const url = target ? driveFolderUrl(target) : (f.webViewLink ?? (f.mimeType === FOLDER ? driveFolderUrl(f.id) : `https://drive.google.com/file/d/${f.id}/view`));
        out.push({ id: f.id, name: f.name, mimeType: f.mimeType, url, folder: f.mimeType === FOLDER, modifiedAt: f.modifiedTime ?? null, stamp: stampOf(f.appProperties), noCopy: f.copyRequiresWriterPermission === true });
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    return out;
  }

  /** One authorised call. 404 → null; a refusal that is no rate limit → DriveAccessError. */
  private async call(what: string, url: string, init: RequestInit = {}): Promise<Response | null> {
    const res = await this.fetchFn(url, { ...init, headers: { Authorization: `Bearer ${await this.token()}`, ...(init.headers as Record<string, string> | undefined) } });
    if (res.ok) return res;
    if (res.status === 404) return null;
    throw failure(what, res.status, await res.text());
  }

  private json(method: string, body: unknown): RequestInit {
    return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  }

  async getNode(id: string) {
    const res = await this.call("Reading a Drive folder", `${API}/files/${encodeURIComponent(id)}?fields=${NODE_FIELDS}&supportsAllDrives=true`);
    return res ? nodeOf((await res.json()) as RawNode) : null;
  }

  /** The shared drive the root is in: searches over a whole drive name it. */
  private driveId: Promise<string | null> | null = null;
  private inDrive() {
    this.driveId ??= (async () => {
      const res = await this.call("Reading the Drive root", `${API}/files/${encodeURIComponent(this.root)}?fields=driveId&supportsAllDrives=true`);
      return res ? (((await res.json()) as { driveId?: string }).driveId ?? null) : null;
    })().catch((e) => {
      this.driveId = null;
      throw e;
    });
    return this.driveId;
  }

  private async nodes(query: string, wholeDrive = false): Promise<DriveNode[]> {
    const drive = wholeDrive ? await this.inDrive() : null;
    const out: DriveNode[] = [];
    let pageToken: string | undefined;
    do {
      const url = `${API}/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(${NODE_FIELDS})&orderBy=createdTime&pageSize=100&${ALL_DRIVES}${drive ? `&corpora=drive&driveId=${encodeURIComponent(drive)}` : ""}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
      const res = await this.call("Drive search", url);
      if (!res) throw new Error("Drive search failed (404)");
      const page = (await res.json()) as { nextPageToken?: string; files: RawNode[] };
      out.push(...page.files.map(nodeOf));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return out;
  }

  findStamped(stamp: DriveStamp, parentId?: string) {
    const has = Object.entries(propsOf(stamp)).map(([k, v]) => `appProperties has { key='${k}' and value='${q(v)}' }`);
    return this.nodes([...has, ...(parentId ? [`'${q(parentId)}' in parents`] : [])].join(" and "), !parentId);
  }

  foldersNamed(parentId: string, name: string) {
    return this.nodes(`name = '${q(name)}' and '${q(parentId)}' in parents and mimeType = '${FOLDER}' and trashed = false`);
  }

  async newFolderId() {
    const res = await this.call("Reserving a Drive id", `${API}/files/generateIds?count=1&space=drive&type=files`);
    const id = res ? ((await res.json()) as { ids?: string[] }).ids?.[0] : undefined;
    if (!id) throw new Error("Drive gave no id for a new folder");
    return id;
  }

  async createFolder({ id, name, parentId, stamp }: { id: string; name: string; parentId: string; stamp: DriveStamp }) {
    const res = await this.fetchFn(`${API}/files?supportsAllDrives=true&fields=${NODE_FIELDS}`, {
      ...this.json("POST", { id, name, mimeType: FOLDER, parents: [parentId], appProperties: propsOf(stamp) }),
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
    });
    if (res.ok) return nodeOf((await res.json()) as RawNode);
    const text = await res.text();
    // Made by an earlier try whose answer got lost.
    if (res.status === 409) {
      const node = await this.getNode(id);
      if (node) return node;
    }
    throw failure("Creating Drive folder", res.status, text);
  }

  async patchNode(id: string, patch: { name?: string; stamp?: DriveStamp; trashed?: boolean; move?: { from: string; to: string } }) {
    const move = patch.move ? `&addParents=${encodeURIComponent(patch.move.to)}&removeParents=${encodeURIComponent(patch.move.from)}` : "";
    const body = {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.trashed !== undefined ? { trashed: patch.trashed } : {}),
      ...(patch.stamp ? { appProperties: propsOf(patch.stamp) } : {}),
    };
    if (!(await this.call("Changing a Drive file", `${API}/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id${move}`, this.json("PATCH", body)))) throw new Error(`Changing a Drive file failed (404): ${id}`);
  }

  async readers(id: string) {
    const out: string[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.call("Reading who may open a folder", `${API}/files/${encodeURIComponent(id)}/permissions?supportsAllDrives=true&pageSize=100&fields=nextPageToken,permissions(id,role,view,expirationTime)${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
      if (!res) throw new Error(`Reading who may open a folder failed (404): ${id}`);
      const page = (await res.json()) as { nextPageToken?: string; permissions?: Array<{ id: string; role: string; view?: string; expirationTime?: string }> };
      // "metadata" (folders with limited access): sees the name, not the content.
      out.push(...(page.permissions ?? []).filter((p) => p.view !== "metadata").map((p) => `${p.id}:${p.role}${p.view ? `~${p.view}` : ""}${p.expirationTime ? `~until ${p.expirationTime}` : ""}`));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return out.sort();
  }

  /** Writes HTML that Drive converts into a Google Doc. */
  private async writeDoc(existing: string | null, meta: object, html: string) {
    const boundary = `mesa${crypto.randomUUID().replace(/-/g, "")}`;
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${html}\r\n--${boundary}--`;
    const res = await this.call(
      "Writing a Doc",
      `https://www.googleapis.com/upload/drive/v3/files${existing ? `/${encodeURIComponent(existing)}` : ""}?uploadType=multipart&supportsAllDrives=true&fields=id`,
      { method: existing ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }
    );
    if (!res) throw new DriveRejectedError("Writing a Doc failed (404)");
    const id = ((await res.json()) as { id: string }).id;
    return { id, url: `https://docs.google.com/document/d/${id}/edit` };
  }

  createDoc(folderId: string, name: string, html: string, stamp: DriveStamp) {
    return this.writeDoc(null, { name, mimeType: GOOGLE_DOC_MIME, parents: [folderId], appProperties: propsOf(stamp) }, html);
  }

  lockDoc(id: string) {
    return this.lock(id, true);
  }

  async replaceDoc(id: string, html: string, stamp: DriveStamp) {
    // The app's exports are read-only in Drive (content restriction): unlocked for the write, locked again after it,
    // whatever became of the write. A Doc left open is an error of its own.
    await this.lock(id, false);
    let failed: unknown;
    const doc = await this.writeDoc(id, { appProperties: propsOf(stamp) }, html).catch((e) => {
      failed = e ?? new Error("Writing a Doc failed");
      return null;
    });
    try {
      await this.lock(id, true);
    } catch (e) {
      const open = `The Doc ${id} is not read-only again: ${e instanceof Error ? e.message : e}`;
      throw new Error(failed ? `${failed instanceof Error ? failed.message : failed} – ${open}` : open);
    }
    if (!doc) throw failed;
    return doc;
  }

  async createShortcut(folderId: string, name: string, targetId: string, stamp: DriveStamp) {
    const res = await this.call(
      `Creating the shortcut "${name}"`,
      `${API}/files?supportsAllDrives=true&fields=id`,
      this.json("POST", { name, mimeType: DRIVE_SHORTCUT_MIME, parents: [folderId], shortcutDetails: { targetId }, appProperties: propsOf(stamp) })
    );
    if (!res) throw new DriveRejectedError(`Creating the shortcut "${name}" failed (404)`);
    return { id: ((await res.json()) as { id: string }).id };
  }

  /** Locks a file against edits ("This file is generated by the MESA app") or unlocks it. */
  private async lock(fileId: string, readOnly: boolean) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ contentRestrictions: [readOnly ? { readOnly: true, reason: "Made by the MESA events app – change it in the app; it is exported again." } : { readOnly: false }] }),
    });
    if (!res.ok) throw failure(`${readOnly ? "Locking" : "Unlocking"} a Doc`, res.status, await res.text());
  }

  async copyFile(fileId: string, folderId: string, stamp: DriveStamp) {
    const res = await this.fetchFn(`${API}/files/${encodeURIComponent(fileId)}/copy?supportsAllDrives=true&fields=id,webViewLink`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ parents: [folderId], appProperties: propsOf(stamp) }),
    });
    if (!res.ok) throw failure(`Copying a file`, res.status, await res.text());
    const f = (await res.json()) as { id: string; webViewLink?: string };
    return { id: f.id, url: f.webViewLink ?? `https://drive.google.com/file/d/${f.id}/view` };
  }

  async ensureFolder(path: string[]) {
    let id = this.root;
    for (const name of path) id = await this.child(id, name);
    return { id, url: driveFolderUrl(id) };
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
