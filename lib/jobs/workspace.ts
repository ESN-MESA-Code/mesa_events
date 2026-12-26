// The event's workspace in Drive (2026-12-21), see lib/workspace.ts:
// * drive.sync_workspace – the folder found or created, the two Docs the app
//   writes exported again (read-only in Drive), a shortcut "Photos" to the
//   event's photo folder (made with it if missing), the folder's files listed
//   into event_workspaces (coalescing: saves in a row make one sync);
// * drive.copy_material – the team's own files of another run copied into a
//   subfolder "From <date> run" of this event's workspace.
import type { Job, JobDeps, JobHandler } from "@/lib/jobs/runner";
import type { Json } from "@/types/database";
import { berlinDate } from "@/lib/dates";
import { coerceFields } from "@/lib/description/template";
import { renderDescription } from "@/lib/description/template";
import { eventAddress, formatVenue } from "@/lib/address";
import { eventMeeting, meetingShort } from "@/lib/meeting";
import { coerceDebrief, coercePlaybook, type PlaybookFacts } from "@/lib/playbook";
import { APP_DOCS, DESCRIPTION_DOC, INFO_DOC, PHOTOS_LINK, copyable, descriptionDoc, infoDoc, sortFiles, workspacePath, type WorkspaceFile } from "@/lib/workspace";
import { ensurePhotoFolder } from "@/lib/jobs/photos";
import { DRIVE_SHORTCUT_MIME } from "@/lib/google/types";

const RUNNING = ["confirmed", "understaffed", "completed"];

function payload(job: Job) {
  const p = job.payload as { event_id?: string; from_event_id?: string };
  if (!p.event_id) throw new Error("Job without event_id");
  return p as { event_id: string; from_event_id?: string };
}

const check = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

async function ensureWorkspace(deps: JobDeps, event: { id: string; title: string; starts_at: string }) {
  const row = check(await deps.admin.from("event_workspaces").select("folder_id, folder_url, folder_path").eq("event_id", event.id).maybeSingle(), "workspace");
  const path = workspacePath(berlinDate(event.starts_at), event.title);
  // A renamed or moved event gets its folder under the new name (the old one stays in Drive). Only the
  // event's own folder counts – its date says the semester, whose folders were named differently before 2026-12-25.
  // Deleted in Drive: a new one (2026-12-26).
  if (row?.folder_id && row.folder_url && row.folder_path?.split("/").at(-1) === path.at(-1) && (await deps.google.workspaces.folderExists(row.folder_id))) return { id: row.folder_id, url: row.folder_url };
  const folder = await deps.google.workspaces.ensureFolder(path);
  check(await deps.admin.from("event_workspaces").upsert({ event_id: event.id, folder_id: folder.id, folder_url: folder.url, folder_path: path.join("/") }, { onConflict: "event_id" }), "store workspace");
  return folder;
}

const isAppFile = (f: { name: string; folder: boolean; mimeType: string }) =>
  !f.folder && (f.name === PHOTOS_LINK ? f.mimeType === DRIVE_SHORTCUT_MIME : APP_DOCS.includes(f.name));

/**
 * The shortcut "Photos" to the event's photo folder (the photo drive), the
 * folder made first if the photo job has not yet. Best effort: without the
 * photo drive the workspace is still made (the next sync tries again).
 */
async function linkPhotos(deps: JobDeps, event: { id: string; title: string; starts_at: string; audience: string }, folderId: string): Promise<string | null> {
  try {
    const photos = await ensurePhotoFolder(deps, event);
    await deps.google.workspaces.ensureShortcut(folderId, PHOTOS_LINK, photos.id);
    return photos.url;
  } catch {
    return null;
  }
}

async function listInto(deps: JobDeps, eventId: string, folderId: string) {
  const files: WorkspaceFile[] = (await deps.google.workspaces.listFiles(folderId)).map((f) => ({
    id: f.id,
    name: f.name,
    mime_type: f.mimeType,
    url: f.url,
    folder: f.folder,
    app: isAppFile(f),
    modified_at: f.modifiedAt,
  }));
  return sortFiles(files);
}

export const syncWorkspace: JobHandler = async (job, deps) => {
  const { event_id } = payload(job);
  const event = check(await deps.admin.from("events").select("*, event_categories(name), event_formats(name)").eq("id", event_id).maybeSingle(), "event");
  if (!event) return { skipped: "no event" };
  const existing = check(await deps.admin.from("event_workspaces").select("folder_id").eq("event_id", event_id).maybeSingle(), "workspace");
  // Not made for events that never ran; one already made stays up to date.
  if (!RUNNING.includes(event.status) && !existing?.folder_id) return { skipped: "event not running" };
  try {
    const folder = await ensureWorkspace(deps, event);
    const photosUrl = await linkPhotos(deps, event, folder.id);
    const [desc, team, pb, report, facts] = await Promise.all([
      deps.admin.from("descriptions").select("status, fields, approved_fields").eq("event_id", event_id).maybeSingle(),
      deps.admin.from("assignments").select("role, profiles(full_name)").eq("event_id", event_id).eq("status", "active").order("created_at"),
      deps.admin.from("event_playbooks").select("*").eq("event_id", event_id).maybeSingle(),
      // The debrief is the report's (2026-12-21, later).
      deps.admin.from("event_reports").select("*").eq("event_id", event_id).maybeSingle(),
      deps.admin.rpc("playbook_facts_for_job", { event: event_id }),
    ]);
    const appUrl = `${deps.baseUrl.replace(/\/+$/, "")}/events/${event_id}`;
    const d = check(desc, "description");
    const fields = d ? coerceFields(d.approved_fields ?? d.fields) : null;
    const descDoc = await deps.google.workspaces.upsertDoc(folder.id, DESCRIPTION_DOC, descriptionDoc({ title: event.title, html: fields ? renderDescription(fields).html : null, status: d?.status ?? null, appUrl }));
    const infoDocRef = await deps.google.workspaces.upsertDoc(
      folder.id,
      INFO_DOC,
      infoDoc({
        title: event.title,
        startsAt: event.starts_at,
        endsAt: event.ends_at,
        location: formatVenue(event.location, eventAddress(event)),
        meeting: meetingShort(eventMeeting(event)),
        category: (event.event_categories as { name: string } | null)?.name ?? null,
        format: (event.event_formats as { name: string } | null)?.name ?? null,
        capacity: event.capacity,
        priceCents: event.price_cents,
        status: event.status,
        team: (check(team, "team") ?? []).map((a) => ({ name: (a.profiles as { full_name: string } | null)?.full_name ?? "?", role: a.role as "oc" | "helper" })),
        helpersNeeded: event.helpers_needed,
        playbook: check(pb, "playbook") ? coercePlaybook(pb.data as unknown as Record<string, unknown>) : null,
        debrief: coerceDebrief(check(report, "report") as unknown as Record<string, unknown> | null),
        facts: (check(facts, "facts") as unknown as PlaybookFacts | null) ?? null,
        appUrl,
        photosUrl,
      })
    );
    const files = await listInto(deps, event_id, folder.id);
    check(
      await deps.admin
        .from("event_workspaces")
        .update({ description_doc_id: descDoc.id, info_doc_id: infoDocRef.id, files: files as unknown as NonNullable<Json>, synced_at: new Date().toISOString(), sync_error: null })
        .eq("event_id", event_id),
      "store files"
    );
    return { folder: workspacePath(berlinDate(event.starts_at), event.title).join("/"), files: files.length };
  } catch (err) {
    // Shown on the Playbook tab ("Drive could not be reached"); the job retries.
    await deps.admin.from("event_workspaces").update({ sync_error: (err instanceof Error ? err.message : String(err)).slice(0, 500) }).eq("event_id", event_id);
    throw err;
  }
};

export const copyMaterial: JobHandler = async (job, deps) => {
  const { event_id, from_event_id } = payload(job);
  if (!from_event_id) throw new Error("Job without from_event_id");
  const [event, from] = await Promise.all([
    deps.admin.from("events").select("id, title, starts_at, status").eq("id", event_id).maybeSingle(),
    deps.admin.from("events").select("id, starts_at").eq("id", from_event_id).maybeSingle(),
  ]);
  const ev = check(event, "event");
  const src = check(from, "source event");
  if (!ev || !src) return { skipped: "no event" };
  const source = check(await deps.admin.from("event_workspaces").select("folder_id").eq("event_id", from_event_id).maybeSingle(), "source workspace");
  if (!source?.folder_id) return { skipped: "no source workspace" };
  const folder = await ensureWorkspace(deps, ev);
  const target = await deps.google.workspaces.ensureChild(folder.id, `From the run on ${berlinDate(src.starts_at)}`);
  let copied = 0;
  // The team's files and folders (two levels deep), not the app's Docs of that run.
  const copyFolder = async (fromId: string, toId: string, depth: number) => {
    // Shortcuts are left out at every level (they point at the other run's photos or elsewhere).
    const items = (await deps.google.workspaces.listFiles(fromId)).filter((f) => f.mimeType !== DRIVE_SHORTCUT_MIME && (depth > 0 || !isAppFile(f)));
    const already = new Set((await deps.google.workspaces.listFiles(toId)).map((f) => f.name));
    for (const f of items) {
      if (f.folder) {
        if (depth < 2) await copyFolder(f.id, (await deps.google.workspaces.ensureChild(toId, f.name)).id, depth + 1);
      } else if (!already.has(f.name)) {
        await deps.google.workspaces.copyFile(f.id, toId);
        copied++;
      }
    }
  };
  await copyFolder(source.folder_id, target.id, 0);
  const files = await listInto(deps, event_id, folder.id);
  check(
    await deps.admin
      .from("event_workspaces")
      .update({ files: files as unknown as NonNullable<Json>, synced_at: new Date().toISOString(), copied_from: from_event_id, copied_at: new Date().toISOString() })
      .eq("event_id", event_id),
    "store files"
  );
  return { copied, into: target.id, copyable: copyable(files).length };
};
