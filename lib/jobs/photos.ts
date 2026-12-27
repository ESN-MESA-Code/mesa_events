// Event photos in Drive (brief 2026-10-29, A), scheduled by
// private.schedule_photo_jobs() (pg_cron, every 5 minutes):
// * drive.ensure_folder – the event's folder
//   <Public|Internal Events>/<semester>/<yyyy-MM-dd Title>,
//   made once and kept through renames (lib/jobs/driveFolders.ts);
// * drive.count_photos – the number of files in it (coalescing: "Check
//   again" and the hourly count share one job per event);
// * chat.photo_reminder – "starts now – take pictures" and, the next
//   morning, "upload here" with the folder link, once each (idempotency key
//   per event and kind; fixed Chat message ids on top).
import type { Job, JobDeps, JobHandler } from "@/lib/jobs/runner";
import { eventFolder, folderClaim, RUNNING, shownError, withClaim, type EventFolder } from "@/lib/jobs/driveFolders";
import { problemText } from "@/lib/driveProblems";
import { photoStartMessage, photoUploadMessage } from "@/lib/chatMessages";

const eventIdOf = (job: Job) => {
  const id = (job.payload as { event_id?: string }).event_id;
  if (!id) throw new Error("Job without event_id");
  return id;
};

async function loadEvent(deps: JobDeps, id: string) {
  const { data, error } = await deps.admin.from("events").select("id, title, starts_at, audience, status, chat_space_name").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** The event's photo folder, in its claim (lib/jobs/driveFolders.ts). */
export const photoFolder = (deps: JobDeps, eventId: string, create = true) => withClaim(deps, folderClaim(eventId, "photos"), (claim) => eventFolder(deps, claim, eventId, "photos", create));

/** The workspace links the photo folder: exported again when that is another one now, or stopped, or back. */
async function refreshLink(deps: JobDeps, id: string, folder: EventFolder) {
  const { data: ws, error } = await deps.admin.from("event_workspaces").select("folder_id, photos_folder_id, photos_error").eq("event_id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!ws?.folder_id) return;
  if (folder.state === "ok" ? ws.photos_folder_id === folder.id : folder.state === "none" || !ws.photos_folder_id) return;
  const { error: e } = await deps.admin.rpc("enqueue_job", { job_kind: "drive.workspace_sync", job_payload: { event_id: id }, key: `drive.workspace_sync:${id}`, job_event: id, coalescing: true });
  if (e) throw new Error(e.message);
}

export const ensureFolder: JobHandler = async (job, deps) => {
  const id = eventIdOf(job);
  const folder = await photoFolder(deps, id);
  if (folder.state === "none") return { skipped: "event not running" };
  await refreshLink(deps, id, folder);
  return folder.state === "ok" ? { folder: folder.path } : { stopped: folder.problem };
};

export const countPhotos: JobHandler = async (job, deps) => {
  const eventId = eventIdOf(job);
  const { data: row, error } = await deps.admin.from("event_photo_folders").select("folder_id").eq("event_id", eventId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row?.folder_id) return { skipped: "no folder yet" };
  const now = new Date().toISOString();
  try {
    const folder = await photoFolder(deps, eventId, false);
    await refreshLink(deps, eventId, folder);
    // In the bin, moved away …: the hand-in says so; the last count stays.
    if (folder.state !== "ok") return folder.state === "stopped" ? { stopped: folder.problem } : { skipped: "event gone" };
    const n = await deps.google.drive.countFiles(folder.id);
    const { error: e } = await deps.admin.from("event_photo_folders").update({ photo_count: n, counted_at: now, count_error: null }).eq("event_id", eventId).eq("folder_id", folder.id);
    if (e) throw new Error(e.message);
    return { photos: n };
  } catch (err) {
    // Shown on the hand-in ("Drive could not be read"), so the OC can tick by hand; then retried.
    await deps.admin.from("event_photo_folders").update({ count_error: shownError(err) }).eq("event_id", eventId);
    throw err;
  }
};

export const photoReminder: JobHandler = async (job, deps) => {
  const kind = (job.payload as { kind?: string }).kind;
  if (kind !== "start" && kind !== "upload") throw new Error(`Unknown photo reminder "${kind}"`);
  const event = await loadEvent(deps, eventIdOf(job));
  if (!event || !RUNNING.includes(event.status)) return { skipped: "event not running" };
  if (!event.chat_space_name) return { skipped: "no Chat space" };
  if (kind === "start") {
    await deps.google.chat.postMessage(event.chat_space_name, photoStartMessage(event.title), `photos-start-${event.id}`);
    return { posted: "start" };
  }
  const folder = await photoFolder(deps, event.id);
  if (folder.state === "none") return { skipped: "event not running" };
  if (folder.state === "stopped") {
    // Tried again, and IT hears of it in the end.
    throw new Error(`No photo folder to upload to: ${problemText(folder.problem)}`);
  }
  // Until the report is in, the reminder asks for it (as the bot's report button did).
  const { data: report, error: reportError } = await deps.admin.from("event_reports").select("event_id").eq("event_id", event.id).maybeSingle();
  if (reportError) throw new Error(reportError.message);
  const reportUrl = report ? null : `${deps.baseUrl}/events/${event.id}/hand-in#event-report`;
  const name = folder.path.split("/").at(-1)!;
  await deps.google.chat.postMessage(event.chat_space_name, photoUploadMessage(event.title, { url: folder.url, name }, reportUrl), `photos-upload-${event.id}`);
  return { posted: "upload", folder: folder.path };
};
