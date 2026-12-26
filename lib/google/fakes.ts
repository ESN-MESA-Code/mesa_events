// Fakes of the Google clients, for development and tests. Two flavours:
// * Memory* – in-process state, for unit tests,
// * Db*     – the fake_* tables (migration 20261028000050_dev_fakes.sql),
//             used by the app without a service account, so the result of
//             the jobs can be inspected (tests, /admin).
// Both behave like the real clients: idempotent creates and posts.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DRIVE_FOLDER_MIME, DRIVE_SHORTCUT_MIME, GOOGLE_DOC_MIME, type CalendarClient, type CalendarEntryBody, type CalendarLabel, type ChatClient, type ChatSpace, type DirectoryClient, type DriveClient, type DriveFile, type PostedAs, type StatusContent } from "@/lib/google/types";
import { CalendarGoneError } from "@/lib/google/calendar";
import { chatMessageId } from "@/lib/google/chat";
import { checkCard, checkEntry, checkLabels, checkMessage, checkSpaceDetails, checkSpaceName } from "@/lib/google/rules";
import { driveFolderUrl } from "@/lib/photos";
import type { Database, Json } from "@/types/database";

type Admin = SupabaseClient<Database>;

const spaceUrl = (name: string) => `https://chat.google.com/room/${name.split("/")[1]}`;
const newSpaceName = () => `spaces/FAKE${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;

// ── Memory ──────────────────────────────────────────────────────────────────

export class MemoryChatClient implements ChatClient {
  spaces = new Map<string, { displayName: string; description: string; guidelines: string; requestId: string; members: Set<string> }>();
  messages = new Map<string, { space: string; text: string; edits: number; pinned?: boolean }>();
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

  async postMessage(space: string, text: string, messageId: string) {
    this.maybeFail();
    checkMessage(text, chatMessageId(messageId));
    const name = `${space}/messages/${chatMessageId(messageId)}`;
    if (!this.messages.has(name)) this.messages.set(name, { space, text, edits: 0 });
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

  async updateStatus(messageName: string, _postedAs: PostedAs, content: StatusContent) {
    checkCard(content);
    return this.updateMessage(messageName, content.text);
  }

  async pinMessage(messageName: string) {
    this.maybeFail();
    this.messages.get(messageName)!.pinned = true;
  }

  async notify(email: string, text: string, messageId: string) {
    await this.postMessage(`dm:${email}`, text, messageId);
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
  folders = new Map<string, { parent: string; name: string }>();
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

  async folderExists(folderId: string) {
    this.maybeFail();
    return this.folders.has(folderId);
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
  docs = new Map<string, { folder: string; name: string; html: string }>();

  async ensureChild(parentId: string, name: string) {
    this.maybeFail();
    const found = [...this.folders].find(([, f]) => f.parent === parentId && f.name === name)?.[0];
    const id = found ?? newFolderId();
    if (!found) this.folders.set(id, { parent: parentId, name });
    return { id, url: driveFolderUrl(id) };
  }

  async listFiles(folderId: string): Promise<DriveFile[]> {
    this.maybeFail();
    const folders = [...this.folders].filter(([, f]) => f.parent === folderId).map(([id, f]) => ({ id, name: f.name, mimeType: DRIVE_FOLDER_MIME, url: driveFolderUrl(id), folder: true, modifiedAt: null }));
    const files = (this.files.get(folderId) ?? []).map((name) => ({ id: `${folderId}/${name}`, name, mimeType: "application/octet-stream", url: `memory://${folderId}/${name}`, folder: false, modifiedAt: null }));
    const docs = [...this.docs].filter(([, d]) => d.folder === folderId).map(([id, d]) => ({ id, name: d.name, mimeType: GOOGLE_DOC_MIME, url: `memory://doc/${id}`, folder: false, modifiedAt: null }));
    const shortcuts = [...this.shortcuts].filter(([, c]) => c.folder === folderId).map(([id, c]) => ({ id, name: c.name, mimeType: DRIVE_SHORTCUT_MIME, url: driveFolderUrl(c.target), folder: false, modifiedAt: null }));
    return [...folders, ...docs, ...shortcuts, ...files];
  }

  /** Shortcuts: id → folder, name, target. */
  shortcuts = new Map<string, { folder: string; name: string; target: string }>();

  async ensureShortcut(folderId: string, name: string, targetId: string) {
    this.maybeFail();
    for (const [id, c] of this.shortcuts) if (c.folder === folderId && c.name === name && c.target !== targetId) this.shortcuts.delete(id);
    const id = [...this.shortcuts].find(([, c]) => c.folder === folderId && c.name === name)?.[0] ?? `shortcut-${crypto.randomUUID().slice(0, 8)}`;
    this.shortcuts.set(id, { folder: folderId, name, target: targetId });
    return { id, url: driveFolderUrl(targetId) };
  }

  async upsertDoc(folderId: string, name: string, html: string) {
    this.maybeFail();
    const id = [...this.docs].find(([, d]) => d.folder === folderId && d.name === name)?.[0] ?? `doc-${crypto.randomUUID().slice(0, 8)}`;
    this.docs.set(id, { folder: folderId, name, html });
    return { id, url: `memory://doc/${id}` };
  }

  async copyFile(fileId: string, folderId: string) {
    this.maybeFail();
    const doc = this.docs.get(fileId);
    if (doc) return this.upsertDoc(folderId, doc.name, doc.html);
    const name = fileId.split("/").at(-1)!;
    this.addFile(folderId, name);
    return { id: `${folderId}/${name}`, url: `memory://${folderId}/${name}` };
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

  async postMessage(space: string, text: string, messageId: string) {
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

  async updateStatus(messageName: string, _postedAs: PostedAs, content: StatusContent) {
    checkCard(content);
    if (!(await this.updateMessage(messageName, content.text))) return false;
    check(await this.db.from("fake_chat_messages").update({ card: content.card as Json }).eq("name", messageName));
    return true;
  }

  async pinMessage(messageName: string) {
    check(await this.db.from("fake_chat_messages").update({ pinned: true }).eq("name", messageName));
  }

  async notify(email: string, text: string, messageId: string) {
    await this.postMessage(`dm:${email}`, text, messageId);
  }
}

/**
 * Folders in fake_drive_folders; files in fake_drive_files stand for what
 * members upload (the demo seed and tests insert them; `npm run
 * fake:drive -- <event id> [n]` adds some by hand).
 */
export class DbDriveClient implements DriveClient {
  constructor(
    private db: Admin,
    private root = FAKE_DRIVE_ROOT
  ) {}

  async ensureFolder(path: string[]) {
    let id = this.root;
    for (const name of path) {
      const existing = check(await this.db.from("fake_drive_folders").select("id").eq("parent_id", id).eq("name", name).maybeSingle());
      if (existing) {
        id = existing.id;
        continue;
      }
      const created = newFolderId();
      // A concurrent run may have created it: the unique (parent, name) keeps one.
      check(await this.db.from("fake_drive_folders").upsert({ id: created, parent_id: id, name }, { onConflict: "parent_id,name", ignoreDuplicates: true }));
      id = check(await this.db.from("fake_drive_folders").select("id").eq("parent_id", id).eq("name", name).single())!.id;
    }
    return { id, url: driveFolderUrl(id) };
  }

  async folderExists(folderId: string) {
    return !!check(await this.db.from("fake_drive_folders").select("id").eq("id", folderId).maybeSingle());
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
    const existing = check(await this.db.from("fake_drive_folders").select("id").eq("parent_id", parentId).eq("name", name).maybeSingle());
    if (existing) return { id: existing.id, url: driveFolderUrl(existing.id) };
    check(await this.db.from("fake_drive_folders").upsert({ id: newFolderId(), parent_id: parentId, name }, { onConflict: "parent_id,name", ignoreDuplicates: true }));
    const id = check(await this.db.from("fake_drive_folders").select("id").eq("parent_id", parentId).eq("name", name).single())!.id;
    return { id, url: driveFolderUrl(id) };
  }

  async listFiles(folderId: string): Promise<DriveFile[]> {
    const [folders, files] = await Promise.all([
      this.db.from("fake_drive_folders").select("id, name, created_at").eq("parent_id", folderId).order("name"),
      this.db.from("fake_drive_files").select("id, file_name, mime_type, modified_at, content").eq("folder_id", folderId).order("file_name"),
    ]);
    return [
      ...(check(folders) ?? []).map((f) => ({ id: f.id, name: f.name, mimeType: DRIVE_FOLDER_MIME, url: driveFolderUrl(f.id), folder: true, modifiedAt: f.created_at })),
      ...(check(files) ?? []).map((f) => ({ id: f.id, name: f.file_name, mimeType: f.mime_type, url: f.mime_type === DRIVE_SHORTCUT_MIME && f.content ? driveFolderUrl(f.content) : fakeFileUrl(f.id), folder: false, modifiedAt: f.modified_at })),
    ];
  }

  /** A shortcut is a file row whose content is the target's id. */
  async ensureShortcut(folderId: string, name: string, targetId: string) {
    const existing = check(await this.db.from("fake_drive_files").select("id, content").eq("folder_id", folderId).eq("file_name", name).maybeSingle());
    if (existing?.content === targetId) return { id: existing.id, url: driveFolderUrl(targetId) };
    const id = existing?.id ?? `fakeshortcut-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    check(await this.db.from("fake_drive_files").upsert({ id, folder_id: folderId, file_name: name, mime_type: DRIVE_SHORTCUT_MIME, size: 0, content: targetId, modified_at: new Date().toISOString() }, { onConflict: "id" }));
    return { id, url: driveFolderUrl(targetId) };
  }

  async upsertDoc(folderId: string, name: string, html: string) {
    const existing = check(await this.db.from("fake_drive_files").select("id").eq("folder_id", folderId).eq("file_name", name).maybeSingle());
    const id = existing?.id ?? `fakedoc-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    check(await this.db.from("fake_drive_files").upsert({ id, folder_id: folderId, file_name: name, mime_type: GOOGLE_DOC_MIME, size: html.length, content: html, modified_at: new Date().toISOString() }, { onConflict: "id" }));
    return { id, url: fakeFileUrl(id) };
  }

  async copyFile(fileId: string, folderId: string) {
    const f = check(await this.db.from("fake_drive_files").select("file_name, mime_type, size, content").eq("id", fileId).maybeSingle());
    if (!f) throw new Error("Fake Drive: no such file");
    const existing = check(await this.db.from("fake_drive_files").select("id").eq("folder_id", folderId).eq("file_name", f.file_name).maybeSingle());
    if (existing) return { id: existing.id, url: fakeFileUrl(existing.id) };
    const id = `fakefile-${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    check(await this.db.from("fake_drive_files").insert({ id, folder_id: folderId, file_name: f.file_name, mime_type: f.mime_type, size: f.size, content: f.content, modified_at: new Date().toISOString() }));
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
