// The event's workspace in Drive (2026-12-21), see lib/workspace.ts:
// * drive.workspace_sync – the event's folder (lib/jobs/driveFolders.ts), the
//   two Docs the app writes exported again (read-only in Drive), a shortcut
//   "Photos" to the event's photo folder, the folder's files listed into
//   event_workspaces (coalescing: saves in a row make one sync). A cancelled
//   event keeps its folder; the info Doc says so;
// * drive.workspace_copy – the team's own files of another run copied into a
//   subfolder "From <date> run" of this event's workspace.
//   Its plan and handover only when asked for. Left out: what fewer people may open than the new folder. Each copy is
//   known by its original's id (drive_copies), never by its name, and only in
//   the workspace it was made for; one that is elsewhere now is not made again.
// "Event plan and handover" is the team's: made once for an event ahead, if there is none, or chosen by them; never
// written again.
// Docs and the shortcut are found by stored id, then stamp (2026-12-27). Drive
// takes no reserved ids for them, so "being made" is stored before (pending_files)
// and the id right after. A retry looks for the stamp in the whole drive; not
// finding it proves nothing. Made again are only those Drive shows in the bin;
// for one that cannot be found a person says so (resolve_event_file()). What is
// wrong with one of them is in file_problems, the others go on. A file without the
// app's stamp is never changed or deleted, whatever its name; exports from
// before the stamps are listed in drive_old_exports.
import type { Job, JobDeps, JobHandler } from "@/lib/jobs/runner";
import type { Json } from "@/types/database";
import { berlinDate } from "@/lib/dates";
import { coerceFields, renderDescription } from "@/lib/description/template";
import { eventAddress, formatVenue } from "@/lib/address";
import { eventMeeting, meetingShort } from "@/lib/meeting";
import { DESCRIPTION_DOC, INFO_DOC, PHOTOS_LINK, PLAN_DOC, copyable, descriptionDoc, infoDoc, looksLikePlan, planDoc, sortFiles, type WorkspaceFile } from "@/lib/workspace";
import { photoFolder } from "@/lib/jobs/photos";
import { eventFolder, folderClaim, inside, needRoot, sourceFolder, wider, shownError, withClaim, type Claim } from "@/lib/jobs/driveFolders";
import { problemText, type FileProblem } from "@/lib/driveProblems";
import { driveFolderUrl } from "@/lib/photos";
import { DRIVE_FOLDER_MIME, DRIVE_SHORTCUT_MIME, DriveAccessError, DriveRejectedError, GOOGLE_DOC_MIME, type DriveNode } from "@/lib/google/types";

function payload(job: Job) {
  const p = job.payload as { event_id?: string; from_event_id?: string; with_plan?: boolean };
  if (!p.event_id) throw new Error("Job without event_id");
  return p as { event_id: string; from_event_id?: string; with_plan?: boolean };
}

const check = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

type FileKind = "description" | "info" | "photos_link" | "plan";
const COLUMN = { description: "description_doc_id", info: "info_doc_id", photos_link: "photos_shortcut_id", plan: "plan_doc_id" } as const;
const LABEL = { description: DESCRIPTION_DOC, info: INFO_DOC, photos_link: PHOTOS_LINK, plan: PLAN_DOC } as const;
const DOC_IDS = "description_doc_id, info_doc_id, photos_shortcut_id, plan_doc_id, plan_found, plan_ignored, pending_files, replaced_ids";
/** Listings usually lag by up to 20 seconds: until then the job just comes back. After it, somebody has to look. */
const SETTLED = 2 * 60_000;

class FileStop extends Error {
  constructor(readonly problem: FileProblem) {
    super(problem);
  }
}

/** The app's own files in one event's folder; inside the folder's claim. */
function appFiles(deps: JobDeps, claim: Claim, eventId: string, folderId: string) {
  const client = deps.google.workspaces;
  const read = async () => check(await deps.admin.from("event_workspaces").select(DOC_IDS).eq("event_id", eventId).single(), "workspace")!;
  const store = async (kind: FileKind, id: string | null, pending: boolean) => {
    const pending_files = { ...((await read()).pending_files as Record<string, string>) };
    if (pending) pending_files[kind] = new Date().toISOString();
    else delete pending_files[kind];
    const done = check(await deps.admin.from("event_workspaces").update({ [COLUMN[kind]]: id, pending_files } as never).eq("event_id", eventId).eq("folder_id", folderId).select("event_id"), "store file");
    if (!done?.length) throw new Error("The event has another folder now – looked at again");
  };

  /** The one to write to, or null when there is none for certain. */
  const find = async (kind: FileKind): Promise<DriveNode | null> => {
    const usable = async (n: DriveNode) => {
      if (n.mimeType !== (kind === "photos_link" ? DRIVE_SHORTCUT_MIME : GOOGLE_DOC_MIME)) throw new FileStop("kind");
      if (!(await inside(client, n, folderId))) throw new FileStop("moved_out");
      if (wider(await client.readers(n.id), await client.readers(client.root))) throw new FileStop("shared");
      return n;
    };
    const row = await read();
    const id = row[COLUMN[kind]];
    const node = id ? await client.getNode(id) : null;
    if (node?.stamp && (node.stamp.eventId !== eventId || node.stamp.kind !== kind)) throw new FileStop("conflict");
    if (node?.stamp && !node.trashed) return usable(node);
    if (node && !node.stamp) {
      // Written by the version before the stamps, in the minutes both ran.
      check(await deps.admin.from("drive_old_exports").upsert({ file_id: node.id, event_id: eventId, kind, folder_id: folderId }, { onConflict: "file_id,event_id", ignoreDuplicates: true }), "list old export");
    }
    if (id && !node) await needRoot(client);
    // Anywhere in the drive, except in a folder the team replaced on purpose.
    const live: DriveNode[] = [];
    for (const n of await client.findStamped({ eventId, kind })) {
      if (n.trashed) continue;
      const replaced = await Promise.all(row.replaced_ids.map((r) => inside(client, n, r)));
      if (!replaced.includes(true)) live.push(n);
    }
    if (live.length > 1) throw new FileStop("ambiguous");
    if (live[0]) {
      await store(kind, live[0].id, false);
      return usable(live[0]);
    }
    if (id && !node) throw new FileStop("missing");
    const pending = (row.pending_files as Record<string, string>)[kind];
    if (pending && Date.now() - Date.parse(pending) < SETTLED) throw new Error(`"${LABEL[kind]}" may have been made just now – looked for again in a few minutes`);
    if (pending) throw new FileStop("unknown");
    return null;
  };

  const make = async <T extends { id: string }>(kind: FileKind, create: () => Promise<T>): Promise<T> => {
    await claim.hold();
    await store(kind, null, true);
    const made = await create().catch(async (e) => {
      // Drive said no: there is none. Any other error leaves it open.
      if (e instanceof DriveRejectedError) await store(kind, null, false);
      throw e;
    });
    await store(kind, made.id, false);
    return made;
  };

  return {
    find,
    make,
    /**
     * The team's plan: made once, or the Doc they chose. Whatever happens to it then is theirs, so it is only looked
     * for, never written. Another one is made only when somebody asks (resolve_event_file() puts what was there into
     * plan_ignored).
     */
    async ensurePlan(title: string, active: boolean): Promise<{ id: string; url: string; name?: string } | null> {
      const row = await read();
      const found = async (nodes: Array<{ id: string; name: string }>) => {
        const plan_found = nodes.map(({ id, name }) => ({ id, name }));
        if (JSON.stringify(plan_found) !== JSON.stringify(row.plan_found)) check(await deps.admin.from("event_workspaces").update({ plan_found }).eq("event_id", eventId).eq("folder_id", folderId), "store plan");
      };
      const stop = async (problem: FileProblem, nodes: DriveNode[] = []): Promise<never> => {
        await found(nodes);
        throw new FileStop(problem);
      };
      const good = async (n: DriveNode) => {
        await found([]);
        if (n.id !== row.plan_doc_id) await store("plan", n.id, false);
        // For the file list, which may lag behind in Drive, and shows only the top level.
        return { id: n.id, url: `https://docs.google.com/document/d/${n.id}/edit`, name: n.name };
      };
      // While they plan, whoever may edit the folder may edit the plan. (Afterwards the team may close it.)
      const editable = async (n: DriveNode) => {
        if (!active) return;
        const [doc, folder] = [await client.readers(n.id), await client.readers(folderId)];
        if (!doc.length || !folder.length) return stop("unclear");
        const editors = (list: string[]) => list.filter((r) => /:(writer|fileOrganizer|organizer|owner)$/.test(r)).map((r) => r.slice(0, r.indexOf(":")));
        const may = editors(doc);
        if (n.locked || editors(folder).some((e) => !may.includes(e))) return stop("readonly");
      };
      if (row.plan_doc_id) {
        const n = await client.getNode(row.plan_doc_id);
        if (!n) await needRoot(client);
        if (!n) return stop("missing");
        if (n.stamp && (n.stamp.eventId !== eventId || !["plan", "copy"].includes(n.stamp.kind))) return stop("conflict");
        if (n.mimeType !== GOOGLE_DOC_MIME) return stop("kind");
        if (n.trashed) return stop("trashed");
        if (!(await inside(client, n, folderId))) return stop("moved_out");
        await editable(n);
        return good(n);
      }
      const made: DriveNode[] = [];
      const here: DriveNode[] = [];
      for (const n of await client.findStamped({ eventId, kind: "plan" })) {
        if (row.plan_ignored.includes(n.id) || (await Promise.all(row.replaced_ids.map((r) => inside(client, n, r)))).includes(true)) continue;
        made.push(n);
        if (!n.trashed && n.mimeType === GOOGLE_DOC_MIME && (await inside(client, n, folderId))) here.push(n);
      }
      if (here.length > 1) return stop("choose", here);
      if (here[0]) {
        const shown = await good(here[0]);
        await editable(here[0]);
        return shown;
      }
      if (made.length) return stop(made.every((n) => n.trashed) ? "trashed" : "moved_out", made);
      const pending = (row.pending_files as Record<string, string>).plan;
      if (pending) {
        if (Date.now() - Date.parse(pending) < SETTLED) throw new Error(`"${PLAN_DOC}" may have been made just now – looked for again in a few minutes`);
        return stop("unknown");
      }
      // The event is over: nothing to make.
      if (!active) return null;
      // One of the team's own, also in a subfolder? Copies from another run are not this event's plan.
      const theirs: Array<{ id: string; name: string }> = [];
      const look = async (id: string, depth: number) => {
        for (const f of await client.listFiles(id)) {
          if (f.stamp || row.plan_ignored.includes(f.id)) continue;
          if (f.folder && depth < 3) await look(f.id, depth + 1);
          else if (f.mimeType === GOOGLE_DOC_MIME && looksLikePlan(f.name)) theirs.push(f);
        }
      };
      await look(folderId, 0);
      await found(theirs);
      if (theirs.length) throw new FileStop("choose");
      return make("plan", () => client.createDoc(folderId, PLAN_DOC, planDoc({ title }), { eventId, kind: "plan" }));
    },
    async putDoc(kind: "description" | "info", html: string) {
      const stamp = { eventId, kind };
      const node = await find(kind);
      if (node) {
        await claim.hold();
        return client.replaceDoc(node.id, html, stamp);
      }
      const doc = await make(kind, () => client.createDoc(folderId, LABEL[kind], html, stamp));
      await client.lockDoc(doc.id);
      return doc;
    },
  };
}

interface PhotosLink {
  /** The shortcut, when it is the app's own. */
  id: string | null;
  /** The photo folder it leads to. */
  folderId: string | null;
  url: string | null;
  error: string | null;
  problem?: FileProblem;
  retry?: unknown;
}

/** The shortcut "Photos". Its target cannot be changed in Drive: the app's own old one goes to the bin. */
async function linkPhotos(deps: JobDeps, claim: Claim, eventId: string, folderId: string, own: ReturnType<typeof appFiles>): Promise<PhotosLink> {
  const client = deps.google.workspaces;
  const none = { id: null, folderId: null, url: null, error: null };
  let url: string | null = null;
  try {
    const photos = await photoFolder(deps, eventId);
    if (photos.state !== "ok") return { ...none, error: photos.state === "stopped" ? problemText(photos.problem) : null };
    url = photos.url;
    const link = { folderId: photos.id, url, error: null };
    const node = await own.find("photos_link");
    if (node?.targetId === photos.id) return { ...link, id: node.id };
    // One from before the stamps, or the team's, that leads there: enough.
    if (!node && (await client.listFiles(folderId)).some((f) => f.mimeType === DRIVE_SHORTCUT_MIME && f.url === driveFolderUrl(photos.id))) return { ...link, id: null };
    if (node) {
      await claim.hold();
      await client.patchNode(node.id, { trashed: true });
    }
    const made = await own.make("photos_link", () => client.createShortcut(folderId, PHOTOS_LINK, photos.id, { eventId, kind: "photos_link" }));
    return { ...link, id: made.id };
  } catch (err) {
    if (err instanceof FileStop) return { ...none, url, problem: err.problem };
    // The workspace is still made; then the job fails and tries again.
    return { ...none, error: shownError(err), retry: err };
  }
}

/** The files that were exported before the stamps: listed, never copied. */
const oldExports = async (deps: JobDeps, ids: string[]) =>
  new Set(ids.length ? (check(await deps.admin.from("drive_old_exports").select("file_id").in("file_id", ids), "old exports") ?? []).map((o) => o.file_id) : []);

/** The folder's files. `just`: what this job wrote (listings lag behind). Old exports are not offered to anybody. */
async function listInto(deps: JobDeps, eventId: string, folderId: string, photosUrl: string | null, just: WorkspaceFile[] = []) {
  const all = await deps.google.workspaces.listFiles(folderId);
  const old = await oldExports(deps, all.map((f) => f.id));
  const files: WorkspaceFile[] = all
    .filter((f) => !(old.has(f.id) && (f.mimeType === GOOGLE_DOC_MIME || f.url !== photosUrl)))
    .map((f) => ({ id: f.id, name: f.name, mime_type: f.mimeType, url: f.url, folder: f.folder, app: !f.folder && (old.has(f.id) || (f.stamp?.eventId === eventId && f.stamp.kind !== "copy" && f.stamp.kind !== "plan")), modified_at: f.modifiedAt }));
  return { files: sortFiles([...files, ...just.filter((j) => !files.some((f) => f.id === j.id))]), stamps: all.flatMap((f) => (f.stamp?.eventId === eventId ? [{ id: f.id, kind: f.stamp.kind }] : [])) };
}

/** The list is stored without the ways to a photo folder the app stopped at – as that is when it is stored. */
const storeFiles = async (deps: JobDeps, event: string, folder: string, files: WorkspaceFile[]) => void check(await deps.admin.rpc("store_workspace_files", { event, folder, listed: files as unknown as NonNullable<Json> }), "store files");

export const syncWorkspace: JobHandler = async (job, deps) => {
  const { event_id } = payload(job);
  let retry: unknown;
  try {
    const result = await withClaim(deps, folderClaim(event_id, "workspace"), async (claim) => {
      const folder = await eventFolder(deps, claim, event_id, "workspace");
      if (folder.state !== "ok") {
        if (folder.state === "stopped") check(await deps.admin.from("event_workspaces").update({ sync_error: null }).eq("event_id", event_id), "store state");
        // The photo folder does not wait for the series.
        if (folder.state === "stopped" && (folder.problem === "series" || folder.problem === "series_folder")) await photoFolder(deps, event_id);
        return folder.state === "stopped" ? { stopped: folder.problem } : { skipped: "event not running" };
      }
      const problems: Partial<Record<FileKind, FileProblem>> = {};
      const own = appFiles(deps, claim, event_id, folder.id);
      const photos = await linkPhotos(deps, claim, event_id, folder.id, own);
      retry = photos.retry;
      if (photos.problem) problems.photos_link = photos.problem;
      const put = async (kind: "description" | "info", html: string) => {
        try {
          return await own.putDoc(kind, html);
        } catch (e) {
          if (!(e instanceof FileStop)) throw e;
          problems[kind] = e.problem;
          return null;
        }
      };
      // The columns the Docs may show, by name (lib/workspace.ts InfoInput): nothing else is even read.
      const [ev, desc, team] = await Promise.all([
        deps.admin
          .from("events")
          .select(
            "title, starts_at, ends_at, status, capacity, price_cents, helpers_needed, location, address_country, address_street, address_postal_code, address_city, meeting_point, meeting_country, meeting_street, meeting_postal_code, meeting_city, meeting_time, event_categories(name), event_formats(name)"
          )
          .eq("id", event_id)
          .single(),
        deps.admin.from("descriptions").select("approved_fields, published_at").eq("event_id", event_id).maybeSingle(),
        deps.admin.from("assignments").select("role").eq("event_id", event_id).eq("status", "active"),
      ]);
      const event = check(ev, "event")!;
      const d = check(desc, "description");
      const appUrl = `${deps.baseUrl.replace(/\/+$/, "")}/events/${event_id}`;
      // Members read a description once it is published; so does this Doc.
      const html = d?.published_at && d.approved_fields ? renderDescription(coerceFields(d.approved_fields)).html : null;
      const descDoc = await put("description", descriptionDoc({ title: event.title, html, appUrl }));
      const people = check(team, "team") ?? [];
      const info = infoDoc({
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
        team: { oc: people.filter((a) => a.role === "oc").length, helpers: people.filter((a) => a.role === "helper").length },
        helpersNeeded: event.helpers_needed,
        appUrl,
        photosUrl: photos.url,
      });
      const infoRef = await put("info", info);
      const over = Date.parse(event.ends_at ?? event.starts_at) < Date.now();
      const plan = await own.ensurePlan(event.title, ["confirmed", "understaffed"].includes(event.status) && !over).catch((e) => {
        if (!(e instanceof FileStop)) throw e;
        problems.plan = e.problem;
        return null;
      });
      const { files, stamps } = await listInto(deps, event_id, folder.id, photos.url, [
        ...[{ doc: descDoc, name: DESCRIPTION_DOC }, { doc: infoRef, name: INFO_DOC }].flatMap(({ doc, name }) => (doc ? [{ ...doc, name, mime_type: GOOGLE_DOC_MIME, folder: false, app: true, modified_at: new Date().toISOString() }] : [])),
        ...(plan ? [{ ...plan, name: plan.name ?? PLAN_DOC, mime_type: GOOGLE_DOC_MIME, folder: false, app: false, modified_at: new Date().toISOString() }] : []),
        ...(photos.id && photos.url ? [{ id: photos.id, name: PHOTOS_LINK, url: photos.url, mime_type: DRIVE_SHORTCUT_MIME, folder: false, app: true, modified_at: null }] : []),
      ]);
      // A second one with the same stamp (somebody's copy): shown for review, never written to.
      for (const [kind, id] of [["description", descDoc?.id], ["info", infoRef?.id], ["photos_link", photos.id]] as const) {
        if (id && stamps.some((x) => x.kind === kind && x.id !== id)) problems[kind] ??= "duplicate";
      }
      check(
        await deps.admin
          .from("event_workspaces")
          .update({
            photos_error: photos.error,
            photos_folder_id: photos.folderId,
            file_problems: problems,
            sync_error: null,
          })
          .eq("event_id", event_id)
          .eq("folder_id", folder.id),
        "store state"
      );
      await storeFiles(deps, event_id, folder.id, files);
      return { folder: folder.path, files: files.length, ...(photos.error ? { photos: photos.error } : {}), ...(Object.keys(problems).length ? { problems } : {}) };
    });
    if (!retry) return result;
  } catch (err) {
    // Shown on the Playbook tab, also before there is a folder; the job retries, and IT is told in the end.
    await deps.admin.from("event_workspaces").upsert({ event_id, sync_error: shownError(err) }, { onConflict: "event_id" });
    throw err;
  }
  throw new Error(`The link to the photo folder: ${shownError(retry)}`);
};

export const copyMaterial: JobHandler = async (job, deps) => {
  const { event_id, from_event_id, with_plan } = payload(job);
  if (!from_event_id) throw new Error("Job without from_event_id");
  const src = check(await deps.admin.from("events").select("id, starts_at").eq("id", from_event_id).maybeSingle(), "source event");
  if (!src) return { skipped: "no event" };
  const client = deps.google.workspaces;
  const source = await sourceFolder(deps, from_event_id);
  if (!source) return { skipped: "no source workspace" };
  // That run's plan and handover: only when somebody asked for it.
  const theirPlan = check(await deps.admin.from("event_workspaces").select("plan_doc_id").eq("event_id", from_event_id).single(), "source plan")!.plan_doc_id;
  const isPlan = (f: { id: string; name: string; mimeType: string; stamp?: { kind: string } | null }) => f.id === theirPlan || f.stamp?.kind === "plan" || (f.mimeType === GOOGLE_DOC_MIME && looksLikePlan(f.name));
  return withClaim(deps, folderClaim(event_id, "workspace"), async (claim) => {
    const folder = await eventFolder(deps, claim, event_id, "workspace");
    if (folder.state !== "ok") return folder.state === "stopped" ? { stopped: folder.problem } : { skipped: "event not running" };
    const drive = await client.readers(client.root);
    let copied = 0;
    let leftOut = 0;
    /** An earlier copy that is not where, or what, it should be: somebody has to look. */
    let unclear = 0;
    const table = () => deps.admin.from("drive_copies");
    const known = new Map((check(await table().select("source_id, target_id, started_at").eq("event_id", event_id).eq("folder_id", folder.id), "copies") ?? []).map((c) => [c.source_id, c]));
    const track = async (source_id: string, target_id: string | null) => void check(await table().upsert({ event_id, source_id, folder_id: folder.id, target_id, started_at: new Date().toISOString() }, { onConflict: "event_id,source_id" }), "note copy");
    const stampFor = (source: string) => ({ eventId: event_id, kind: "copy", source }) as const;
    /** Is this the copy of `source` in this workspace? The team may sort it into another folder of it. */
    const isCopy = async (n: DriveNode, source: string, mimeType: string) =>
      n.mimeType === mimeType && n.stamp?.kind === "copy" && n.stamp.eventId === event_id && n.stamp.source === source && (await inside(client, n, folder.id));

    /** The folder the copies of `sourceId` go into, or null when that is not certain. Its id is noted before it is made. */
    const copyFolderOf = async (sourceId: string, name: string, parentId: string): Promise<string | null> => {
      let id = known.get(sourceId)?.target_id ?? null;
      const node = id ? await client.getNode(id) : null;
      if (node && !node.trashed) return (await isCopy(node, sourceId, DRIVE_FOLDER_MIME)) ? node.id : null;
      if (!id || node) await track(sourceId, (id = await client.newFolderId()));
      await claim.hold();
      try {
        return (await client.createFolder({ id, name, parentId, stamp: stampFor(sourceId) })).id;
      } catch (e) {
        // Made once and gone for good since: Drive takes its id for no other folder.
        if (e instanceof DriveRejectedError && /\(409\)/.test(e.message)) return null;
        throw e;
      }
    };
    const copyOne = async (id: string, mimeType: string, toId: string): Promise<"copied" | "there" | "left out" | "unclear"> => {
      const before = known.get(id);
      if (before?.target_id) {
        const node = await client.getNode(before.target_id);
        // In the bin: asked for again. Not to be found: nobody knows.
        if (!node?.trashed) return node && (await isCopy(node, id, mimeType)) ? "there" : "unclear";
      } else if (before) {
        const live = (await client.findStamped(stampFor(id))).filter((n) => !n.trashed);
        // Those of a workspace that was replaced do not count.
        const here = await Promise.all(live.map((n) => isCopy(n, id, mimeType)));
        const made = live.filter((_, i) => here[i]);
        if (made.length === 1) {
          await track(id, made[0]!.id);
          return "there";
        }
        if (!made.length && Date.now() - Date.parse(before.started_at) < SETTLED) throw new Error("A file may have been copied just now – looked for again in a few minutes");
        return "unclear";
      }
      await claim.hold();
      await track(id, null);
      try {
        await track(id, (await client.copyFile(id, toId, stampFor(id))).id);
        return "copied";
      } catch (e) {
        if (e instanceof DriveRejectedError) check(await table().delete().eq("event_id", event_id).eq("source_id", id), "note copy");
        if (e instanceof DriveAccessError) return "left out";
        throw e;
      }
    };
    /** Who may open it; null when Drive does not say (then it is left out). */
    const readers = (id: string) =>
      client.readers(id).catch((e) => {
        if (e instanceof DriveAccessError) return null;
        throw e;
      });
    const target = await copyFolderOf(source.id, `From the run on ${berlinDate(src.starts_at)}`, folder.id);
    // The team's files and folders (two levels deep), not the app's Docs of that run.
    const copyFolder = async (fromId: string, toId: string, depth: number) => {
      const audience = await client.readers(toId);
      if (wider(audience, drive)) throw new Error("The folder for the copies is open to people outside the shared drive");
      const listed = await client.listFiles(fromId);
      const old = await oldExports(deps, listed.map((f) => f.id));
      // Shortcuts are left out at every level (they point at the other run's photos or elsewhere), and so is any
      // Doc named like the app's: without the stamp it may be an old export.
      const items = listed.filter((f) => f.mimeType !== DRIVE_SHORTCUT_MIME && (!f.stamp || f.stamp.kind === "copy" || f.stamp.kind === "plan") && !old.has(f.id) && !(f.mimeType === GOOGLE_DOC_MIME && [DESCRIPTION_DOC, INFO_DOC].includes(f.name)));
      for (const f of items) {
        if (!with_plan && isPlan(f)) continue;
        // A copy takes over the new folder's readers: nobody may gain access by it.
        const now = await readers(f.id);
        if (!now || wider(audience, now) || f.noCopy || (f.folder && depth >= 2)) {
          leftOut++;
        } else if (f.folder) {
          const into = await copyFolderOf(f.id, f.name, toId);
          if (into) await copyFolder(f.id, into, depth + 1);
          else unclear++;
        } else {
          const what = await copyOne(f.id, f.mimeType, toId);
          if (what === "copied") copied++;
          if (what === "left out") leftOut++;
          if (what === "unclear") unclear++;
        }
      }
    };
    if (target) await copyFolder(source.id, target, 0);
    else unclear++;
    const linked = check(await deps.admin.from("event_workspaces").select("photos_folder_id").eq("event_id", event_id).single(), "workspace")!.photos_folder_id;
    const { files } = await listInto(deps, event_id, folder.id, linked && driveFolderUrl(linked));
    check(
      await deps.admin
        .from("event_workspaces")
        .update({ copied_from: from_event_id, copied_at: new Date().toISOString(), copy_left_out: leftOut, copy_unclear: unclear })
        .eq("event_id", event_id)
        .eq("folder_id", folder.id),
      "store copy"
    );
    await storeFiles(deps, event_id, folder.id, files);
    return { copied, left_out: leftOut, unclear, into: target, copyable: copyable(files).length };
  });
};
