// The Google services the platform uses, as small interfaces. Real
// fetch-based clients (directory.ts, chat.ts, drive.ts) and fakes
// (fakes.ts) implement them; lib/google/index.ts picks one.

export interface DirectoryClient {
  /** Email addresses of the group's users, nested groups included, suspended users left out. */
  groupMemberEmails(group: string): Promise<string[]>;
  isGroupMember(group: string, email: string): Promise<boolean>;
}

import type { ChatPost } from "@/lib/chatMarkup";

export interface ChatSpace {
  /** Resource name, e.g. "spaces/AAAA1234" */
  name: string;
  url: string;
}

/** A message that is kept up to date: plain text, and the same as a card (used when the Chat app posts it). */
export interface StatusContent {
  text: string;
  /** Google's Card v2 (header, sections with widgets). */
  card: Record<string, unknown>;
  /** What a phone's notification says for the card. */
  fallback: string;
}

/** Where a message goes: a reply in the thread of `replyTo` (a message's name), or – without it – the main conversation. */
export interface PostOptions {
  replyTo?: string | null;
}

/** Who wrote a status message – only the author can edit it. */
export type PostedAs = "user" | "app";

export interface ChatClient {
  /** Creates a space; the same requestId returns the same space (idempotent). */
  createSpace(input: { displayName: string; requestId: string }): Promise<ChatSpace>;
  /** A new name, after the event moved or was renamed. */
  renameSpace(space: string, displayName: string): Promise<void>;
  /** Space description (at most 4,096 characters) and guidelines (at most 5,000). */
  updateSpaceDetails(space: string, details: { description: string; guidelines: string }): Promise<void>;
  /** Adding an existing member or removing a missing one is not an error. */
  addMember(space: string, email: string): Promise<void>;
  removeMember(space: string, email: string): Promise<void>;
  /** Posts a message; the same messageId posts it only once. Returns its resource name. */
  postMessage(space: string, post: string | ChatPost, messageId: string, options?: PostOptions): Promise<{ name: string }>;
  /** Edits a message; false when somebody deleted it (post it again). */
  updateMessage(messageName: string, text: string): Promise<boolean>;
  /** Posts a space's status message: a card from the Chat app where that is set up, otherwise text from the bot user. */
  postStatus(space: string, content: StatusContent, messageId: string): Promise<{ name: string; postedAs: PostedAs }>;
  /** The status as a card, in place of one posted as text; null where the Chat app cannot post. */
  upgradeStatus(space: string, content: StatusContent, messageId: string): Promise<{ name: string } | null>;
  /** Deletes a message of the bot user. False when Google refuses (it has replies); one already gone is fine. */
  deleteMessage(messageName: string): Promise<boolean>;
  /** Edits it; false when somebody deleted it (post it again). */
  updateStatus(messageName: string, postedAs: PostedAs, content: StatusContent): Promise<boolean>;
  /** Pins a message in its space; one already pinned is not an error. */
  pinMessage(messageName: string): Promise<void>;
  /** Sends a direct message to a person (notifications); idempotent per messageId. */
  notify(email: string, post: string | ChatPost, messageId: string): Promise<void>;
}

/** A named colour of a calendar; its entries refer to it by id. */
export interface CalendarLabel {
  id: string;
  name: string;
  /** Hexadecimal, "#039be5". */
  color: string;
}

/** The parts of a Google Calendar event the app writes. */
export interface CalendarEntryBody {
  summary: string;
  description: string;
  location: string;
  start: { dateTime: string };
  end: { dateTime: string };
  eventLabelId: string;
  transparency: "opaque" | "transparent";
  status: "confirmed";
  source: { title: string; url: string };
}

/** Members' "MESA Events" calendars, each in the member's own account. */
export interface CalendarClient {
  createCalendar(email: string, input: { summary: string; description: string; labels: CalendarLabel[] }): Promise<string>;
  /** Not an error when it is gone already. */
  deleteCalendar(email: string, calendarId: string): Promise<void>;
  /** Creates the entry with this id or replaces it. */
  putEntry(email: string, calendarId: string, id: string, body: CalendarEntryBody): Promise<void>;
  /** Not an error when it is gone already. */
  deleteEntry(email: string, calendarId: string, id: string): Promise<void>;
}

export interface DriveClient {
  /**
   * The folder at `path` below the client's root (the photo drive's
   * DRIVE_PHOTOS_FOLDER_ID, or the workspace drive's DRIVE_WORKSPACES_FOLDER_ID),
   * e.g. ["Public Events", "2026 WiSe", "2026-11-02 Pub quiz"]; missing folders are created,
   * existing ones of the same name reused (idempotent).
   */
  ensureFolder(path: string[]): Promise<{ id: string; url: string }>;
  /** Files in the folder and its subfolders (not the folders themselves, nothing trashed). */
  countFiles(folderId: string): Promise<number>;
  /** Type and size of a file (a Telegram picture given as a Drive link). */
  fileInfo(fileId: string): Promise<{ mimeType: string; size: number; name: string }>;
  /** The file's content. */
  download(fileId: string): Promise<Uint8Array>;
  /** A folder `name` directly in `parentId`, found or created (event workspaces: copied subfolders). */
  ensureChild(parentId: string, name: string): Promise<{ id: string; url: string }>;
  /** The folder's top level: files and subfolders, nothing trashed, by name. */
  listFiles(folderId: string): Promise<DriveFile[]>;
  /** A copy of a file in another folder (same name), stamped with its original. */
  copyFile(fileId: string, folderId: string, stamp: DriveStamp): Promise<{ id: string; url: string }>;

  // Identity (2026-12-27): folders, Docs and shortcuts by id and stamp, never by name alone.
  /** The configured folder everything is below. */
  readonly root: string;
  /** Null when there is no such file, or the app may not see it. DriveAccessError when Drive says no. */
  getNode(id: string): Promise<DriveNode | null>;
  /** What carries this stamp, the bin included, oldest first; with `parentId` only directly in that folder. */
  findStamped(stamp: DriveStamp, parentId?: string): Promise<DriveNode[]>;
  /** Folders of this name directly in `parentId`, not in the bin, oldest first. */
  foldersNamed(parentId: string, name: string): Promise<DriveNode[]>;
  /** An id for a folder that is made later: making it twice with the same id gives one folder. */
  newFolderId(): Promise<string>;
  createFolder(input: { id: string; name: string; parentId: string; stamp: DriveStamp }): Promise<DriveNode>;
  /** Name, stamp, bin and place in one call. */
  patchNode(id: string, patch: { name?: string; stamp?: DriveStamp; trashed?: boolean; move?: { from: string; to: string } }): Promise<void>;
  /**
   * Who gets at the file or folder (inherited access too) and how, sorted:
   * "<permission id>:<role>", with "~…" behind it when the access ends some
   * day or covers only a part.
   */
  readers(id: string): Promise<string[]>;
  /** A Google Doc from HTML. Drive takes no reserved ids for these: store the answer's id at once, then lockDoc(). */
  createDoc(folderId: string, name: string, html: string, stamp: DriveStamp): Promise<{ id: string; url: string }>;
  /** Read-only in Drive. */
  lockDoc(id: string): Promise<void>;
  /** Unlocked for the write and locked again, also when the write fails. */
  replaceDoc(id: string, html: string, stamp: DriveStamp): Promise<{ id: string; url: string }>;
  createShortcut(folderId: string, name: string, targetId: string, stamp: DriveStamp): Promise<{ id: string }>;
}

/** What the app writes on the things it makes (appProperties: only the app sees them). */
export interface DriveStamp {
  /** Null for semester folders. */
  eventId: string | null;
  kind: "workspace" | "photos" | "description" | "info" | "photos_link" | "container" | "copy" | "plan";
  /** A copy: the id of the original. */
  source?: string;
}

export interface DriveNode {
  id: string;
  name: string;
  mimeType: string;
  parentId: string | null;
  /** In the bin, by itself or with a folder above it. */
  trashed: boolean;
  stamp: DriveStamp | null;
  /** A shortcut's target. */
  targetId: string | null;
  /** Read-only for everybody ("Lock file"). */
  locked?: boolean;
}

/** Drive answered no, or was never asked: nothing was done. (Any other error leaves open whether it was.) */
export class DriveRejectedError extends Error {}
/** Drive refuses this to the app: trying again does not help. */
export class DriveAccessError extends DriveRejectedError {}
/** Too many requests in this minute. Neither refused nor gone: the job comes back later. */
export class DriveBusyError extends DriveRejectedError {}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  folder: boolean;
  modifiedAt: string | null;
  stamp?: DriveStamp | null;
  /** Its owner lets readers neither copy nor download it. */
  noCopy?: boolean;
}

export const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
export const GOOGLE_DOC_MIME = "application/vnd.google-apps.document";
export const DRIVE_SHORTCUT_MIME = "application/vnd.google-apps.shortcut";

/** Mentions in Chat message text. */
export const mention = (email: string) => `<users/${email}>`;
export const MENTION_ALL = "<users/all>";

/** Google raised this from 150 (checked 2026-12-25, reference of spaces.spaceDetails). */
export const SPACE_DESCRIPTION_MAX = 4096;
export const SPACE_GUIDELINES_MAX = 5000;
