// Picks the Google clients: the real ones when a service account is
// configured (GOOGLE_MODE=real or unset with GOOGLE_SERVICE_ACCOUNT_*), the
// database-backed fakes otherwise (GOOGLE_MODE=fake, the default locally).
// Staging (APP_ENV=staging) always gets the fakes, whatever else is set.
// Server only.
import type { SupabaseClient } from "@supabase/supabase-js";
import { GoogleCalendarClient } from "@/lib/google/calendar";
import { GoogleChatClient } from "@/lib/google/chat";
import { GoogleDirectoryClient } from "@/lib/google/directory";
import { GoogleDriveClient } from "@/lib/google/drive";
import { DbCalendarClient, DbChatClient, DbDirectoryClient, DbDriveClient, FAKE_WORKSPACES_ROOT } from "@/lib/google/fakes";
import { serviceAccountFromEnv } from "@/lib/google/serviceAccount";
import type { CalendarClient, ChatClient, DirectoryClient, DriveClient } from "@/lib/google/types";
import type { Database } from "@/types/database";

export interface GoogleClients {
  mode: "real" | "fake";
  chat: ChatClient;
  /** The photo drive (DRIVE_PHOTOS_FOLDER_ID). */
  drive: DriveClient;
  /** The event workspaces' own shared drive (DRIVE_WORKSPACES_FOLDER_ID), apart from the photos. */
  workspaces: DriveClient;
  directory: DirectoryClient;
  /** Members' own calendars (used with GOOGLE_CALENDAR_SYNC=on). */
  calendar: CalendarClient;
}

export function googleMode(env: Record<string, string | undefined> = process.env): "real" | "fake" {
  if (env.APP_ENV === "staging" || env.GOOGLE_MODE === "fake") return "fake";
  if (env.GOOGLE_MODE === "real") return "real";
  return serviceAccountFromEnv(env) ? "real" : "fake";
}

class NotConfigured implements ChatClient, DriveClient {
  constructor(private what: string) {}
  private fail(): never {
    throw new Error(`${this.what} is not configured`);
  }
  createSpace = async () => this.fail();
  renameSpace = async () => this.fail();
  updateSpaceDetails = async () => this.fail();
  addMember = async () => this.fail();
  removeMember = async () => this.fail();
  postMessage = async () => this.fail();
  updateMessage = async () => this.fail();
  postStatus = async () => this.fail();
  upgradeStatus = async () => this.fail();
  deleteMessage = async () => this.fail();
  updateStatus = async () => this.fail();
  pinMessage = async () => this.fail();
  notify = async () => this.fail();
  ensureFolder = async () => this.fail();
  countFiles = async () => this.fail();
  fileInfo = async () => this.fail();
  download = async () => this.fail();
  ensureChild = async () => this.fail();
  listFiles = async () => this.fail();
  copyFile = async () => this.fail();
  readonly root = "";
  getNode = async () => this.fail();
  findStamped = async () => this.fail();
  foldersNamed = async () => this.fail();
  newFolderId = async () => this.fail();
  createFolder = async () => this.fail();
  patchNode = async () => this.fail();
  readers = async () => this.fail();
  createDoc = async () => this.fail();
  lockDoc = async () => this.fail();
  replaceDoc = async () => this.fail();
  createShortcut = async () => this.fail();
}

export function googleClients(admin: SupabaseClient<Database>, env: Record<string, string | undefined> = process.env): GoogleClients {
  if (googleMode(env) === "fake") {
    return {
      mode: "fake",
      chat: new DbChatClient(admin),
      drive: new DbDriveClient(admin, env.DRIVE_PHOTOS_FOLDER_ID || undefined),
      workspaces: new DbDriveClient(admin, env.DRIVE_WORKSPACES_FOLDER_ID || FAKE_WORKSPACES_ROOT),
      directory: new DbDirectoryClient(admin),
      calendar: new DbCalendarClient(admin),
    };
  }
  const sa = serviceAccountFromEnv(env);
  if (!sa) throw new Error("GOOGLE_MODE=real needs GOOGLE_SERVICE_ACCOUNT_EMAIL with GOOGLE_SERVICE_ACCOUNT_KEY or the GCP_* workload identity federation variables");
  return {
    mode: "real",
    directory: new GoogleDirectoryClient(sa, env.GOOGLE_ADMIN_SUBJECT || undefined),
    calendar: new GoogleCalendarClient(sa),
    chat: env.GOOGLE_CHAT_SUBJECT ? new GoogleChatClient(sa, env.GOOGLE_CHAT_SUBJECT, fetch, { cards: env.GOOGLE_CHAT_CARDS !== "off" }) : new NotConfigured("Google Chat (GOOGLE_CHAT_SUBJECT)"),
    drive: env.DRIVE_PHOTOS_FOLDER_ID
      ? new GoogleDriveClient(sa, env.DRIVE_PHOTOS_FOLDER_ID, env.GOOGLE_DRIVE_SUBJECT || undefined)
      : new NotConfigured("Google Drive (DRIVE_PHOTOS_FOLDER_ID)"),
    workspaces: env.DRIVE_WORKSPACES_FOLDER_ID
      ? new GoogleDriveClient(sa, env.DRIVE_WORKSPACES_FOLDER_ID, env.GOOGLE_DRIVE_SUBJECT || undefined)
      : new NotConfigured("Google Drive for the event workspaces (DRIVE_WORKSPACES_FOLDER_ID)"),
  };
}
