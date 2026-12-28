// Fakes of the Google clients, for development and tests. Two flavours:
// * Memory* – in-process state, for unit tests,
// * Db*     – the fake_* tables (migration 20261028000050_dev_fakes.sql),
//             used by the app without a service account, so the result of
//             the jobs can be inspected (tests, /admin).
// Both behave like the real clients: idempotent creates and posts.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DRIVE_FOLDER_MIME, DRIVE_SHORTCUT_MIME, GOOGLE_DOC_MIME, type CalendarClient, type CalendarEntryBody, type CalendarLabel, type ChatClient, type ChatSpace, type DirectoryClient, type DriveClient, type DriveFile, type DriveNode, type DriveStamp, type PostedAs, type PostOptions, type StatusContent } from "@/lib/google/types";
import { postAsText, type ChatPost } from "@/lib/chatMarkup";
import { CalendarGoneError } from "@/lib/google/calendar";
import { chatMessageId } from "@/lib/google/chat";
import { checkCard, checkEntry, checkLabels, checkMessage, checkPost, checkSpaceDetails, checkSpaceName } from "@/lib/google/rules";
import { driveFolderUrl } from "@/lib/photos";
import type { Database, Json } from "@/types/database";

type Admin = SupabaseClient<Database>;

const spaceUrl = (name: string) => `https://chat.google.com/room/${name.split("/")[1]}`;
const newSpaceName = () => `spaces/FAKE${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;

// ── Memory ──────────────────────────────────────────────────────────────────

export class MemoryChatClient implements ChatClient {
  spaces = new Map<string, { displayName: string; description: string; guidelines: string; requestId: string; members: Set<string> }>();
  messages = new Map<string, { space: string; text: string; edits: number; pinned?: boolean; replyTo?: string | null }>();
  /** Fails the next n calls (retry tests). */
  failNext = 0;

  private maybeFail() {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error("Fake Chat API failure");
    }
  }

  async createSpace({ displayName, requestId }: { displayName: string; requestId: string }): Promise<ChatSpace> {
    this.maybeFail();
    checkSpaceName(displayName);
    for (const [name, s] of this.spaces) if (s.requestId === requestId) return { name, url: spaceUrl(name) };
    const name = newSpaceName();
    this.spaces.set(name, { displayName, description: "", guidelines: "", requestId, members: new Set() });
    return { name, url: spaceUrl(name) };
  }

  private space(name: string) {
    const s = this.spaces.get(name);
    if (!s) throw new Error(`Fake Chat: no space ${name}`);
    return s;
  }

  async renameSpace(space: string, displayName: string) {
    this.maybeFail();
    checkSpaceName(displayName);
    this.space(space).displayName = displayName;
  }

  async updateSpaceDetails(space: string, details: { description: string; guidelines: string }) {
    this.maybeFail();
    checkSpaceDetails(details);
    Object.assign(this.space(space), details);
  }

  async addMember(space: string, email: string) {
    this.maybeFail();
    this.space(space).members.add(email);
  }

  async removeMember(space: string, email: string) {
    this.maybeFail();
    this.space(space).members.delete(email);
  }

  async postMessage(space: string, post: string | ChatPost, messageId: string, { replyTo }: PostOptions = {}) {
    this.maybeFail();
    checkPost(post);
    const text = postAsText(post);
    checkMessage(text, chatMessageId(messageId));
    const name = `${space}/messages/${chatMessageId(messageId)}`;
    if (!this.messages.has(name)) this.messages.set(name, { space, text, edits: 0, replyTo });
    return { name };
  }

  async updateMessage(messageName: string, text: string) {
    this.maybeFail();
    checkMessage(text);
    const m = this.messages.get(messageName);
    if (!m) return false;
    m.text = text;
    m.edits++;
    return true;
  }

  async postStatus(space: string, content: StatusContent, messageId: string) {
    checkCard(content);
    return { ...(await this.postMessage(space, content.text, messageId)), postedAs: "user" as const };
  }

  /** The fakes keep both forms in one message: nothing to replace. */
  async upgradeStatus() {
    return null;
  }

  async deleteMessage(messageName: string) {
    this.maybeFail();
    this.messages.delete(messageName);
    return true;
  }

  async updateStatus(messageName: string, _postedAs: PostedAs, content: StatusContent) {
    checkCard(content);
    return this.updateMessage(messageName, content.text);
  }

  async pinMessage(messageName: string) {
    this.maybeFail();
    this.messages.get(messageName)!.pinned = true;
  }

  async notify(email: string, post: string | ChatPost, messageId: string) {
    await this.postMessage(`dm:${email}`, post, messageId);
  }
}

/** A 1×1 PNG: what the fake Drive "downloads". */
const FAKE_PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137]);

/** The fake photo drive's root when DRIVE_PHOTOS_FOLDER_ID is not set. */
export const FAKE_DRIVE_ROOT = "fake-photos-root";
/** The fake workspace drive's root when DRIVE_WORKSPACES_FOLDER_ID is not set. */
export const FAKE_WORKSPACES_ROOT = "fake-workspaces-root";
const newFolderId = () => `fakefolder-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

export class MemoryDriveClient implements DriveClient {
  /** id → folder */
  folders = new Map<string, { parent: string; name: string; trashed?: boolean; stamp?: DriveStamp | null; shared?: string[] }>();
  /** Files uploaded by "members": folder id → file names. */
  files = new Map<string, string[]>();
  failNext = 0;

  constructor(public root = FAKE_DRIVE_ROOT) {}

  private maybeFail() {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error("Fake Drive API failure");
    }
  }

  async ensureFolder(path: string[]) {
    this.maybeFail();
    let id = this.root;
    for (const name of path) {
      const found = [...this.folders].find(([, f]) => f.parent === id && f.name === name)?.[0];
      if (found) id = found;
      else {
        const created = newFolderId();
        this.folders.set(created, { parent: id, name });
        id = created;
      }
    }
    return { id, url: driveFolderUrl(id) };
  }

  /** While on, listings and searches miss what is made (real Drive: up to 20 seconds); reading by id does not. */
  lagging = false;
  private late = new Set<string>();
  settleListings() {
    this.lagging = false;
    this.late.clear();
  }
  private made(id: string) {
    if (this.lagging) this.late.add(id);
  }

  /** Makes the next folder, Doc or shortcut, then "loses" the answer (tests). */
  loseNextAnswer = false;
  private answered<T>(v: T): T {
    if (!this.loseNextAnswer) return v;
    this.loseNextAnswer = false;
    throw new Error("Fake Drive: the answer got lost");
  }

  /** The next lockDoc() fails (tests). */
  failNextLock = false;
  /** Exactly these may open the file or folder, whatever its parent says (tests: limited access). */
  only = new Map<string, string[]>();

  private node(id: string): DriveNode | null {
    if (id === this.root) return { id, name: "root", mimeType: DRIVE_FOLDER_MIME, parentId: null, trashed: false, stamp: null, targetId: null };
    const f = this.folders.get(id);
    if (f) return { id, name: f.name, mimeType: DRIVE_FOLDER_MIME, parentId: f.parent, trashed: !!f.trashed || !!(f.parent !== this.root && this.node(f.parent)?.trashed), stamp: f.stamp ?? null, targetId: null };
    const d = this.docs.get(id);
    if (d) return { id, name: d.name, mimeType: d.mime ?? GOOGLE_DOC_MIME, parentId: d.folder, trashed: !!d.trashed, stamp: d.stamp ?? null, targetId: null, ...(d.locked ? { locked: true } : {}) };
    const c = this.shortcuts.get(id);
    return c ? { id, name: c.name, mimeType: DRIVE_SHORTCUT_MIME, parentId: c.folder, trashed: !!c.trashed, stamp: c.stamp ?? null, targetId: c.target } : null;
  }

  async getNode(id: string) {
    this.maybeFail();
    return this.node(id);
  }

  async findStamped(stamp: DriveStamp, parentId?: string) {
    this.maybeFail();
    return [...this.folders.keys(), ...this.docs.keys(), ...this.shortcuts.keys()]
      .map((id) => this.node(id)!)
      .filter((n) => !this.late.has(n.id) && n.stamp?.kind === stamp.kind && n.stamp.eventId === stamp.eventId && (!stamp.source || n.stamp.source === stamp.source) && (!parentId || n.parentId === parentId));
  }

  async foldersNamed(parentId: string, name: string) {
    this.maybeFail();
    return [...this.folders.keys()].map((id) => this.node(id)!).filter((n) => !this.late.has(n.id) && n.parentId === parentId && n.name === name && !n.trashed);
  }

  async newFolderId() {
    this.maybeFail();
    return newFolderId();
  }

  async createFolder({ id, name, parentId, stamp }: { id: string; name: string; parentId: string; stamp: DriveStamp }) {
    this.maybeFail();
    if (!this.folders.has(id)) {
      this.folders.set(id, { parent: parentId, name, stamp });
      this.made(id);
    }
    return this.answered(this.node(id)!);
  }

  async patchNode(id: string, patch: { name?: string; stamp?: DriveStamp; trashed?: boolean; move?: { from: string; to: string } }) {
    this.maybeFail();
    const f = this.folders.get(id);
    const x = f ?? this.docs.get(id) ?? this.shortcuts.get(id);
    if (!x) throw new Error("Fake Drive: no such file");
    if (patch.name !== undefined) x.name = patch.name;
    if (patch.stamp) x.stamp = patch.stamp;
    if (patch.trashed !== undefined) x.trashed = patch.trashed;
    if (patch.move && f) f.parent = patch.move.to;
  }

  async readers(id: string): Promise<string[]> {
    this.maybeFail();
    const only = this.only.get(id);
    if (only) return [...only].sort();
    if (id === this.root) return ["members:reader"];
    const f = this.folders.get(id) ?? this.docs.get(id) ?? this.shortcuts.get(id);
    const parent = f ? ("parent" in f ? f.parent : f.folder) : id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : this.root;
    return [...(await this.readers(parent)), ...((f as { shared?: string[] } | undefined)?.shared ?? [])].sort();
  }

  async createDoc(folderId: string, name: string, html: string, stamp: DriveStamp) {
    this.maybeFail();
    const id = `doc-${crypto.randomUUID().slice(0, 8)}`;
    this.docs.set(id, { folder: folderId, name, html, stamp });
    this.made(id);
    return this.answered({ id, url: `memory://doc/${id}` });
  }

  async lockDoc(id: string) {
    if (this.failNextLock) {
      this.failNextLock = false;
      throw new Error("Fake Drive: locking failed");
    }
    this.docs.get(id)!.locked = true;
  }

  async replaceDoc(id: string, html: string, stamp: DriveStamp) {
    this.maybeFail();
    Object.assign(this.docs.get(id)!, { html, stamp });
    await this.lockDoc(id);
    return { id, url: `memory://doc/${id}` };
  }

  async createShortcut(folderId: string, name: string, targetId: string, stamp: DriveStamp) {
    this.maybeFail();
    const id = `shortcut-${crypto.randomUUID().slice(0, 8)}`;
    this.shortcuts.set(id, { folder: folderId, name, target: targetId, stamp });
    this.made(id);
    return this.answered({ id });
  }

  /** A member puts a file into a folder (tests). */
  addFile(folderId: string, name: string) {
    this.files.set(folderId, [...(this.files.get(folderId) ?? []), name]);
  }

  /** Pictures for Telegram (tests): file id → type and size. */
  images = new Map<string, { mimeType: string; size: number; name: string }>();

  async fileInfo(fileId: string) {
    const f = this.images.get(fileId);
    if (!f) throw new Error("Fake Drive: no such file");
    return f;
  }

  async download(fileId: string) {
    return FAKE_PNG.slice(0, Math.min(FAKE_PNG.length, (await this.fileInfo(fileId)).size));
  }

  async countFiles(folderId: string): Promise<number> {
    this.maybeFail();
    const sub = [...this.folders].filter(([, f]) => f.parent === folderId).map(([id]) => id);
    let n = (this.files.get(folderId) ?? []).length;
    for (const id of sub) n += await this.countFiles(id);
    return n;
  }

  /** Docs the app wrote: id → folder, name, HTML. */
  docs = new Map<string, { folder: string; name: string; html: string; mime?: string; noCopy?: boolean; trashed?: boolean; locked?: boolean; shared?: string[]; stamp?: DriveStamp }>();

  async ensureChild(parentId: string, name: string) {
    this.maybeFail();
    const found = [...this.folders].find(([, f]) => f.parent === parentId && f.name === name)?.[0];
    const id = found ?? newFolderId();
    if (!found) this.folders.set(id, { parent: parentId, name });
    return { id, url: driveFolderUrl(id) };
  }

  async listFiles(folderId: string): Promise<DriveFile[]> {
    this.maybeFail();
    const folders = [...this.folders].filter(([, f]) => f.parent === folderId && !f.trashed).map(([id, f]) => ({ id, name: f.name, mimeType: DRIVE_FOLDER_MIME, url: driveFolderUrl(id), folder: true, modifiedAt: null, stamp: f.stamp }));
    const files = (this.files.get(folderId) ?? []).map((name) => ({ id: `${folderId}/${name}`, name, mimeType: "application/octet-stream", url: `memory://${folderId}/${name}`, folder: false, modifiedAt: null }));
    const docs = [...this.docs].filter(([, d]) => d.folder === folderId && !d.trashed).map(([id, d]) => ({ id, name: d.name, mimeType: d.mime ?? GOOGLE_DOC_MIME, url: `memory://doc/${id}`, folder: false, modifiedAt: null, stamp: d.stamp, noCopy: d.noCopy }));
    const shortcuts = [...this.shortcuts].filter(([, c]) => c.folder === folderId && !c.trashed).map(([id, c]) => ({ id, name: c.name, mimeType: DRIVE_SHORTCUT_MIME, url: driveFolderUrl(c.target), folder: false, modifiedAt: null, stamp: c.stamp }));
    return [...folders, ...docs, ...shortcuts, ...files].filter((f) => !this.late.has(f.id));
  }

  /** Shortcuts: id → folder, name, target. */
  shortcuts = new Map<string, { folder: string; name: string; target: string; trashed?: boolean; shared?: string[]; stamp?: DriveStamp }>();

  async copyFile(fileId: string, folderId: string, stamp: DriveStamp) {
    this.maybeFail();
    const doc = this.docs.get(fileId);
    const id = `doc-${crypto.randomUUID().slice(0, 8)}`;
    this.docs.set(id, { folder: folderId, name: doc?.name ?? fileId.split("/").at(-1)!, html: doc?.html ?? "", mime: doc ? doc.mime : "application/octet-stream", stamp });
    this.made(id);
    return this.answered({ id, url: `memory://doc/${id}` });
  }
}

export class MemoryDirectoryClient implements DirectoryClient {
  constructor(public groups: Record<string, string[]> = {}) {}

  async groupMemberEmails(group: string) {
    return (this.groups[group] ?? []).map((e) => e.toLowerCase());
  }

  async isGroupMember(group: string, email: string) {
    return (await this.groupMemberEmails(group)).includes(email.toLowerCase());
  }
}

// ── Database ────────────────────────────────────────────────────────────────

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Fake Google store: ${res.error.message}`);
  return res.data;
}

export class DbChatClient implements ChatClient {
  constructor(private db: Admin) {}

  async createSpace({ displayName, requestId }: { displayName: string; requestId: string }): Promise<ChatSpace> {
    checkSpaceName(displayName);
    const existing = check(await this.db.from("fake_chat_spaces").select("name").eq("request_id", requestId).maybeSingle());
    if (existing) return { name: existing.name, url: spaceUrl(existing.name) };
    const name = newSpaceName();
    check(await this.db.from("fake_chat_spaces").insert({ name, display_name: displayName, request_id: requestId }));
    return { name, url: spaceUrl(name) };
  }

  async renameSpace(space: string, displayName: string) {
    checkSpaceName(displayName);
    check(await this.db.from("fake_chat_spaces").update({ display_name: displayName }).eq("name", space));
  }

  async updateSpaceDetails(space: string, details: { description: string; guidelines: string }) {
    checkSpaceDetails(details);
    check(await this.db.from("fake_chat_spaces").update(details).eq("name", space));
  }

  async addMember(space: string, email: string) {
    check(await this.db.from("fake_chat_members").upsert({ space, email }, { onConflict: "space,email", ignoreDuplicates: true }));
  }

  async removeMember(space: string, email: string) {
    check(await this.db.from("fake_chat_members").delete().eq("space", space).eq("email", email));
  }

  async postMessage(space: string, post: string | ChatPost, messageId: string) {
    checkPost(post);
    const text = postAsText(post);
    checkMessage(text, chatMessageId(messageId));
    const name = `${space}/messages/${chatMessageId(messageId)}`;
    check(await this.db.from("fake_chat_messages").upsert({ name, space, text }, { onConflict: "name", ignoreDuplicates: true }));
    return { name };
  }

  async updateMessage(messageName: string, text: string) {
    checkMessage(text);
    const msg = check(await this.db.from("fake_chat_messages").select("edits").eq("name", messageName).maybeSingle());
    if (!msg) return false;
    check(
      await this.db
        .from("fake_chat_messages")
        .update({ text, edits: msg.edits + 1, updated_at: new Date().toISOString() })
        .eq("name", messageName)
    );
    return true;
  }

  async postStatus(space: string, content: StatusContent, messageId: string) {
    checkCard(content);
    const { name } = await this.postMessage(space, content.text, messageId);
    check(await this.db.from("fake_chat_messages").update({ card: content.card as Json }).eq("name", name));
    return { name, postedAs: "user" as const };
  }

  /** The fakes keep both forms in one message: nothing to replace. */
  async upgradeStatus() {
    return null;
  }

  async deleteMessage(messageName: string) {
    check(await this.db.from("fake_chat_messages").delete().eq("name", messageName));
    return true;
  }

  async updateStatus(messageName: string, _postedAs: PostedAs, content: StatusContent) {
    checkCard(content);
    if (!(await this.updateMessage(messageName, content.text))) return false;
    check(await this.db.from("fake_chat_messages").update({ card: content.card as Json }).eq("name", messageName));
    return true;
  }

  async pinMessage(messageName: string) {
    check(await this.db.from("fake_chat_messages").update({ pinned: true }).eq("name", messageName));
  }

  async notify(email: string, post: string | ChatPost, messageId: string) {
    await this.postMessage(`dm:${email}`, post, messageId);
  }
}

/**
 * Folders in fake_drive_folders; files in fake_drive_files stand for what
 * members upload (the demo seed and tests insert them; `npm run
 * fake:drive -- <event id> [n]` adds some by hand).
 *
 * The tables still allow a name only once per folder, because the version
 * before 2026-12-27 upserts on it (real Drive has no such rule). Until a later
 * release drops that, the second of two gets " (2)".
 */
export class DbDriveClient implements DriveClient {
  constructor(
    private db: Admin,
    readonly root = FAKE_DRIVE_ROOT
  ) {}

  async ensureFolder(path: string[]) {
    let id = this.root;
    for (const name of path) id = (await this.ensureChild(id, name)).id;
    return { id, url: driveFolderUrl(id) };
  }

  private async inBin(folderId: string | null): Promise<boolean> {
    for (let id = folderId; id && id !== this.root; ) {
      const f: { parent_id: string; trashed: boolean } | null = check(await this.db.from("fake_drive_folders").select("parent_id, trashed").eq("id", id).maybeSingle());
      if (!f) return false;
      if (f.trashed) return true;
      id = f.parent_id;
    }
    return false;
  }

  private async folderNode(f: { id: string; name: string; parent_id: string; stamp: Json | null }): Promise<DriveNode> {
    return { id: f.id, name: f.name, mimeType: DRIVE_FOLDER_MIME, parentId: f.parent_id, trashed: await this.inBin(f.id), stamp: f.stamp as unknown as DriveStamp | null, targetId: null };
  }

  private async fileNode(f: { id: string; file_name: string; folder_id: string; mime_type: string; trashed: boolean; stamp: Json | null; content: string | null }): Promise<DriveNode> {
    return { id: f.id, name: f.file_name, mimeType: f.mime_type, parentId: f.folder_id, trashed: f.trashed || (await this.inBin(f.folder_id)), stamp: f.stamp as unknown as DriveStamp | null, targetId: f.mime_type === DRIVE_SHORTCUT_MIME ? f.content : null };
  }

  async getNode(id: string): Promise<DriveNode | null> {
    if (id === this.root) return { id, name: "root", mimeType: DRIVE_FOLDER_MIME, parentId: null, trashed: false, stamp: null, targetId: null };
    const folder = check(await this.db.from("fake_drive_folders").select("*").eq("id", id).maybeSingle());
    if (folder) return this.folderNode(folder);
    const file = check(await this.db.from("fake_drive_files").select("*").eq("id", id).maybeSingle());
    return file ? this.fileNode(file) : null;
  }

  async findStamped(stamp: DriveStamp, parentId?: string) {
    const match = stamp as unknown as NonNullable<Json>;
    let folders = this.db.from("fake_drive_folders").select("*").contains("stamp", match as never).order("created_at");
    let files = this.db.from("fake_drive_files").select("*").contains("stamp", match as never).order("created_at");
    if (parentId) {
      folders = folders.eq("parent_id", parentId);
      files = files.eq("folder_id", parentId);
    }
    return [...(await Promise.all((check(await folders) ?? []).map((f) => this.folderNode(f)))), ...(await Promise.all((check(await files) ?? []).map((f) => this.fileNode(f))))];
  }

  async foldersNamed(parentId: string, name: string) {
    const rows = check(await this.db.from("fake_drive_folders").select("*").eq("parent_id", parentId).eq("name", name).order("created_at")) ?? [];
    return (await Promise.all(rows.map((f) => this.folderNode(f)))).filter((n) => !n.trashed);
  }

  async newFolderId() {
    return newFolderId();
  }

  /** Writes under `name`, or the next free "name (2)" (the unique names above). */
  private async named(name: string, write: (name: string) => PromiseLike<{ error: { message: string; code?: string } | null }>) {
    for (let i = 1; ; i++) {
      const { error } = await write(i === 1 ? name : `${name} (${i})`);
      if (!error) return;
      if (error.code !== "23505" || !error.message.includes("name") || i > 50) throw new Error(`Fake Google store: ${error.message}`);
    }
  }

  async createFolder({ id, name, parentId, stamp }: { id: string; name: string; parentId: string; stamp: DriveStamp }) {
    await this.named(name, (free) => this.db.from("fake_drive_folders").upsert({ id, name: free, parent_id: parentId, stamp: stamp as unknown as NonNullable<Json> }, { onConflict: "id", ignoreDuplicates: true }));
    return (await this.getNode(id))!;
  }

  async patchNode(id: string, patch: { name?: string; stamp?: DriveStamp; trashed?: boolean; move?: { from: string; to: string } }) {
    const both = { ...(patch.stamp ? { stamp: patch.stamp as unknown as NonNullable<Json> } : {}), ...(patch.trashed !== undefined ? { trashed: patch.trashed } : {}) };
    const node = await this.getNode(id);
    if (!node) throw new Error("Fake Drive: no such file");
    const folder = node.mimeType === DRIVE_FOLDER_MIME;
    const write = (name?: string) =>
      folder
        ? this.db.from("fake_drive_folders").update({ ...both, ...(name !== undefined ? { name } : {}), ...(patch.move ? { parent_id: patch.move.to } : {}) }).eq("id", id)
        : this.db.from("fake_drive_files").update({ ...both, ...(name !== undefined ? { file_name: name } : {}) }).eq("id", id);
    if (patch.name === undefined && !patch.move) check(await write());
    else await this.named(patch.name ?? node.name, write);
  }

  async readers(id: string) {
    const out = ["members:reader"];
    const file = check(await this.db.from("fake_drive_files").select("folder_id").eq("id", id).maybeSingle());
    for (let at: string | null = file?.folder_id ?? id; at && at !== this.root; ) {
      const f: { parent_id: string; shared_with: string[] } | null = check(await this.db.from("fake_drive_folders").select("parent_id, shared_with").eq("id", at).maybeSingle());
      out.push(...(f?.shared_with ?? []));
      at = f?.parent_id ?? null;
    }
    return out.sort();
  }

  async createDoc(folderId: string, name: string, html: string, stamp: DriveStamp) {
    const id = `fakedoc-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await this.named(name, (free) => this.db.from("fake_drive_files").insert({ id, folder_id: folderId, file_name: free, mime_type: GOOGLE_DOC_MIME, size: html.length, content: html, stamp: stamp as unknown as NonNullable<Json> }));
    return { id, url: fakeFileUrl(id) };
  }

  /** The preview of a fake Doc cannot be edited anyway. */
  async lockDoc() {}

  async replaceDoc(id: string, html: string, stamp: DriveStamp) {
    check(await this.db.from("fake_drive_files").update({ size: html.length, content: html, stamp: stamp as unknown as NonNullable<Json>, modified_at: new Date().toISOString() }).eq("id", id));
    return { id, url: fakeFileUrl(id) };
  }

  /** A shortcut is a file row whose content is the target's id. */
  async createShortcut(folderId: string, name: string, targetId: string, stamp: DriveStamp) {
    const id = `fakeshortcut-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await this.named(name, (free) => this.db.from("fake_drive_files").insert({ id, folder_id: folderId, file_name: free, mime_type: DRIVE_SHORTCUT_MIME, content: targetId, stamp: stamp as unknown as NonNullable<Json> }));
    return { id };
  }

  async fileInfo(fileId: string) {
    const f = check(await this.db.from("fake_drive_files").select("file_name, mime_type, size").eq("id", fileId).maybeSingle());
    if (!f) throw new Error("Fake Drive: no such file");
    return { mimeType: f.mime_type, size: f.size, name: f.file_name };
  }

  async download(fileId: string) {
    await this.fileInfo(fileId);
    return FAKE_PNG;
  }

  async countFiles(folderId: string, depth = 0): Promise<number> {
    const [{ count }, subs] = await Promise.all([
      this.db.from("fake_drive_files").select("id", { count: "exact", head: true }).eq("folder_id", folderId),
      this.db.from("fake_drive_folders").select("id").eq("parent_id", folderId),
    ]);
    let n = count ?? 0;
    if (depth + 1 < 3) for (const s of check(subs) ?? []) n += await this.countFiles(s.id, depth + 1);
    return n;
  }

  async ensureChild(parentId: string, name: string) {
    const [found] = await this.foldersNamed(parentId, name);
    if (found) return { id: found.id, url: driveFolderUrl(found.id) };
    const id = newFolderId();
    check(await this.db.from("fake_drive_folders").insert({ id, parent_id: parentId, name }));
    return { id, url: driveFolderUrl(id) };
  }

  async listFiles(folderId: string): Promise<DriveFile[]> {
    const [folders, files] = await Promise.all([
      this.db.from("fake_drive_folders").select("id, name, created_at, stamp").eq("parent_id", folderId).eq("trashed", false).order("name"),
      this.db.from("fake_drive_files").select("id, file_name, mime_type, modified_at, content, stamp").eq("folder_id", folderId).eq("trashed", false).order("file_name"),
    ]);
    return [
      ...(check(folders) ?? []).map((f) => ({ id: f.id, name: f.name, mimeType: DRIVE_FOLDER_MIME, url: driveFolderUrl(f.id), folder: true, modifiedAt: f.created_at, stamp: f.stamp as unknown as DriveStamp | null })),
      ...(check(files) ?? []).map((f) => ({ id: f.id, name: f.file_name, mimeType: f.mime_type, url: f.mime_type === DRIVE_SHORTCUT_MIME && f.content ? driveFolderUrl(f.content) : fakeFileUrl(f.id), folder: false, modifiedAt: f.modified_at, stamp: f.stamp as unknown as DriveStamp | null })),
    ];
  }

  async copyFile(fileId: string, folderId: string, stamp: DriveStamp) {
    const f = check(await this.db.from("fake_drive_files").select("file_name, mime_type, size, content").eq("id", fileId).maybeSingle());
    if (!f) throw new Error("Fake Drive: no such file");
    const id = `fakefile-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await this.named(f.file_name, (free) => this.db.from("fake_drive_files").insert({ id, folder_id: folderId, file_name: free, mime_type: f.mime_type, size: f.size, content: f.content, stamp: stamp as unknown as NonNullable<Json>, modified_at: new Date().toISOString() }));
    return { id, url: fakeFileUrl(id) };
  }
}

/** Where a fake Drive file opens: the app shows Docs the jobs wrote (local and staging). */
export const fakeFileUrl = (id: string) => `/api/fake-drive/${id}`;

export class DbDirectoryClient implements DirectoryClient {
  constructor(private db: Admin) {}

  async groupMemberEmails(group: string) {
    const rows = check(await this.db.from("fake_directory_members").select("member_email").eq("group_email", group));
    return (rows ?? []).map((r) => r.member_email.toLowerCase());
  }

  async isGroupMember(group: string, email: string) {
    return (await this.groupMemberEmails(group)).includes(email.toLowerCase());
  }
}

export class DbCalendarClient implements CalendarClient {
  constructor(private db: Admin) {}

  async createCalendar(email: string, { summary, labels }: { summary: string; labels: CalendarLabel[] }) {
    checkLabels(labels);
    const id = `fake-${crypto.randomUUID()}@group.calendar.google.com`;
    check(await this.db.from("fake_calendars").insert({ id, email, summary, labels: labels as unknown as NonNullable<Json> }));
    return id;
  }

  async deleteCalendar(email: string, calendarId: string) {
    check(await this.db.from("fake_calendars").delete().eq("id", calendarId).eq("email", email));
  }

  async putEntry(email: string, calendarId: string, id: string, body: CalendarEntryBody) {
    const calendar = check(await this.db.from("fake_calendars").select("labels").eq("id", calendarId).eq("email", email).maybeSingle());
    if (!calendar) throw new CalendarGoneError(`No calendar ${calendarId}`);
    checkEntry(id, body, calendar.labels as unknown as CalendarLabel[]);
    const before = check(await this.db.from("fake_calendar_events").select("writes").eq("calendar_id", calendarId).eq("id", id).maybeSingle());
    check(await this.db.from("fake_calendar_events").upsert({ calendar_id: calendarId, id, body: body as unknown as NonNullable<Json>, writes: (before?.writes ?? 0) + 1 }));
  }

  async deleteEntry(_email: string, calendarId: string, id: string) {
    check(await this.db.from("fake_calendar_events").delete().eq("calendar_id", calendarId).eq("id", id));
  }
}
