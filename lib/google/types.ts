// The Google services the platform uses, as small interfaces. Real
// fetch-based clients (directory.ts, chat.ts, drive.ts) and fakes
// (fakes.ts) implement them; lib/google/index.ts picks one.

export interface DirectoryClient {
  /** Email addresses of the group's users, nested groups included, suspended users left out. */
  groupMemberEmails(group: string): Promise<string[]>;
  isGroupMember(group: string, email: string): Promise<boolean>;
}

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
  postMessage(space: string, text: string, messageId: string): Promise<{ name: string }>;
  /** Edits a message; false when somebody deleted it (post it again). */
  updateMessage(messageName: string, text: string): Promise<boolean>;
  /** Posts a space's status message: a card from the Chat app where that is set up, otherwise text from the bot user. */
  postStatus(space: string, content: StatusContent, messageId: string): Promise<{ name: string; postedAs: PostedAs }>;
  /** Edits it; false when somebody deleted it (post it again). */
  updateStatus(messageName: string, postedAs: PostedAs, content: StatusContent): Promise<boolean>;
  /** Pins a message in its space; one already pinned is not an error. */
  pinMessage(messageName: string): Promise<void>;
  /** Sends a direct message to a person (notifications); idempotent per messageId. */
  notify(email: string, text: string, messageId: string): Promise<void>;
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
  /** Whether the folder is still there (not deleted, not in the bin). */
  folderExists(folderId: string): Promise<boolean>;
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
  /** A Google Doc `name` in the folder, written from HTML: created, or its content replaced (idempotent by name). */
  upsertDoc(folderId: string, name: string, html: string): Promise<{ id: string; url: string }>;
  /** A copy of a file in another folder (same name). */
  copyFile(fileId: string, folderId: string): Promise<{ id: string; url: string }>;
  /**
   * A shortcut `name` in the folder pointing at `targetId` (a folder, possibly
   * in another shared drive): found, or created; one pointing elsewhere is
   * replaced (idempotent by name).
   */
  ensureShortcut(folderId: string, name: string, targetId: string): Promise<{ id: string; url: string }>;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  folder: boolean;
  modifiedAt: string | null;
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
