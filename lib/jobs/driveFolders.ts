// An event's folders in Drive, by identity (2026-12-27). Event + kind is the
// key; the folder is found by the stored id, then by the app's stamp – never
// by its name. All jobs go through here, one at a time per folder (a claim
// that a dead job loses after five minutes):
//
// * a renamed or rescheduled event keeps its folder. A photo folder moves when
//   the semester (or public/internal) changed, a workspace when its team chose
//   another series. A name or place somebody gave it by hand inside the drive
//   stays until the event changes;
// * before anything is changed: is the folder still below the configured
//   root, not in the bin, not another event's, is a workspace open only to
//   the drive's people, and does the move leave that as it is? Otherwise the app stops and says why (lib/driveProblems.ts);
// * a new folder's id is stored before it is made, so a lost answer cannot
//   make a second one, and never for an event that no longer runs.
//
// Drive's listings lag behind by up to 20 seconds after a create or a move
// (measured 2026-12-26), so "not listed" proves nothing: what the app made is
// read by id, and a stop is looked at again every hour (schedule_photo_jobs).
//
// The photo drive's areas and semesters hold nobody's identity: the first time,
// the one folder of that name in its place is taken as it is (two of them stop
// the job); after that it is known by its id like the rest (mustBeContainer()).
//
// A workspace lies in its series: <category>/<series>/<edition> (drive_series).
// A series' folder is never taken by its name: the app makes it, or a person
// says which it is; the six categories are set up by their ids. Without a
// series no workspace is made. Workspaces from
// before (in semester folders) stay where they are, the app does not move
// them; one that turns up in a series' folder belongs to that series.
import { albumTypeOf, withoutType, withType } from "@/lib/albumType";
import { flatName } from "@/lib/folderName";
import type { JobDeps } from "@/lib/jobs/runner";
import type { DriveClient, DriveNode, DriveStamp } from "@/lib/google/types";
import { DRIVE_FOLDER_MIME, DriveAccessError } from "@/lib/google/types";
import { berlinDate } from "@/lib/dates";
import { driveFolderUrl, PHOTO_AREAS, photoFolderName, photoFolderPath, plainFolderName, semesterMeant } from "@/lib/photos";
import { editionName, looksLikeEdition, type Series } from "@/lib/workspace";
import type { DriveProblem } from "@/lib/driveProblems";

export type FolderKind = "workspace" | "photos";
export const RUNNING = ["confirmed", "understaffed", "completed"];

export type EventFolder =
  | { state: "ok"; id: string; url: string; path: string; note?: DriveProblem }
  | { state: "stopped"; problem: DriveProblem }
  /** The event does not run (or is history) and has no folder. */
  | { state: "none" };

const ok = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

export interface Claim {
  key: string;
  token: string;
  /** Before each write: still ours? Throws when another job took over. */
  hold(): Promise<void>;
}

/** Runs `fn` as the only one with this key. Waits a few seconds; then the job fails and is tried again. */
export async function withClaim<T>(deps: JobDeps, key: string, fn: (claim: Claim) => Promise<T>, tries = 10): Promise<T> {
  let token: string | null = null;
  for (let i = 0; !token; i++) {
    token = ok(await deps.admin.rpc("drive_claim", { claim: key, worker: `${process.pid}` }), "claim") as string | null;
    if (token) break;
    if (i + 1 >= tries) throw new Error("Another job is working on this folder – tried again in a moment");
    await new Promise((r) => setTimeout(r, 500));
  }
  const held = token;
  try {
    return await fn({
      key,
      token: held,
      hold: async () => {
        if (!ok(await deps.admin.rpc("drive_renew", { claim: key, held }), "claim")) throw new Error("Another job took over this folder");
      },
    });
  } finally {
    await deps.admin.rpc("drive_release", { claim: key, held });
  }
}

export const folderClaim = (eventId: string, kind: FolderKind) => `event:${eventId}:${kind}`;
const clientOf = (deps: JobDeps, kind: FolderKind): DriveClient => (kind === "workspace" ? deps.google.workspaces : deps.google.drive);

/** Below `top` (by default the configured root)? A folder above it that the app may not see counts as outside. */
export async function inside(client: DriveClient, node: DriveNode, top = client.root): Promise<boolean> {
  let at = node.parentId;
  for (let i = 0; at && i < 12; i++) {
    if (at === top) return true;
    at = (await client.getNode(at))?.parentId ?? null;
  }
  return false;
}

/**
 * May anybody open `a` who may not open `b`? Compared by who, not how: a team
 * that may edit its folder is no new reader. Access to `b` that ends some day
 * or covers only a part ("~") is no reason to give more. An empty list is an
 * unknown one, and counts as yes.
 */
export function wider(a: string[], b: string[]): boolean {
  const who = (list: string[]) => new Set(list.map((r) => r.slice(0, r.indexOf(":"))));
  const known = who(b.filter((r) => !r.includes("~")));
  return !a.length || [...who(a)].some((x) => !known.has(x));
}

/** "Not found" for one folder means little when the whole drive is out of reach. */
export async function needRoot(client: DriveClient) {
  if (!(await client.getNode(client.root))) throw new Error("The shared drive cannot be reached (its folder id, or the app's access to it)");
}

/** Drive has folders of the series' name, and nobody said that one of them is the series'. */
class SeriesFolderFound extends Error {
  constructor(readonly found: DriveNode[]) {
    super("Drive already has a folder with the name of this series");
  }
}

/** A semester folder more people may open than the drive: nothing new goes into it. */
class ContainerShared extends Error {}

/** Stops unless this is the plain folder the app expects at `label`, directly in `within`. */
async function mustBeContainer(deps: JobDeps, client: DriveClient, node: DriveNode | null, within: string, label: string): Promise<string> {
  const no = (why: string) => new Error(`The folder "${label}" in Drive ${why}. The app puts nothing into it until IT has looked (docs/DEPLOY.md)`);
  if (!node) {
    await needRoot(client);
    throw no("is gone, or the app may not see it");
  }
  if (node.trashed) throw no("is in the bin");
  if (node.mimeType !== DRIVE_FOLDER_MIME) throw no("is not a folder");
  if (node.parentId !== within) throw no("was moved");
  const bound = await Promise.all([
    deps.admin.from("event_workspaces").select("event_id").eq("folder_id", node.id).limit(1),
    deps.admin.from("event_photo_folders").select("event_id").eq("folder_id", node.id).limit(1),
  ]);
  if ((node.stamp && (node.stamp.eventId || node.stamp.kind !== "container")) || bound.some((b) => ok(b, "event folders")?.length)) throw no("is an event's own folder");
  if (wider(await client.readers(node.id), await client.readers(client.root))) throw new ContainerShared(no("is shared with more people than the drive").message);
  return node.id;
}

interface Step {
  /** What the app knows the folder by (drive_containers.path). */
  key: string;
  name: string;
  /** For people: "Weekend Trips/Berlin". */
  label: string;
  /** A series: only made by the app, or the folder a person chose. */
  series?: { choice: string | null };
  /** A category, or an area of the photo drive: on real Drive never made or found by name, only set up by its id (scripts/drive-series.sql). */
  fixed?: true;
}
const pathSteps = (path: string[]): Step[] => path.map((name, i) => ({ key: path.slice(0, i + 1).join("/"), name, label: path.slice(0, i + 1).join("/") }));
/** The area first, which is set up by hand; the app makes the semesters. */
const photoSteps = (path: string[]): Step[] => pathSteps(path).map((s, i) => (i ? s : { ...s, fixed: true as const }));

interface SeriesRow extends Series {
  folder_choice: string | null;
}
const SERIES = "id, category, name, folder_choice";
const seriesSteps = (s: SeriesRow): Step[] => [...pathSteps([s.category]).map((c) => ({ ...c, fixed: true as const })), { key: `series:${s.id}`, name: s.name, label: `${s.category}/${s.name}`, series: { choice: s.folder_choice } }];

/** The series whose folder this is, by id. */
async function seriesAt(deps: JobDeps, root: string, folderId: string): Promise<SeriesRow | null> {
  const known = ok(await deps.admin.from("drive_containers").select("path").eq("root_id", root).eq("folder_id", folderId).like("path", "series:%").maybeSingle(), "series folder");
  const q = deps.admin.from("drive_series").select(SERIES);
  return ok(await (known ? q.eq("id", known.path.slice("series:".length)) : q.eq("folder_choice", folderId)).maybeSingle(), "series");
}

/**
 * The folder at the end of `steps` (areas, categories, semesters, a series)
 * below the root. One the app has used before stays the one: gone or moved, it
 * is an error, never replaced by another of the same name.
 */
async function container(deps: JobDeps, client: DriveClient, steps: Step[]): Promise<string> {
  let parent = client.root;
  for (const { key, name, label, series, fixed } of steps) {
    const within = parent;
    parent = await withClaim(deps, `container:${client.root}:${key}`, async (claim) => {
      const table = () => deps.admin.from("drive_containers");
      const row = ok(await table().select("folder_id, reserved_id").eq("root_id", client.root).eq("path", key).maybeSingle(), "semester folder");
      if (row?.folder_id) return mustBeContainer(deps, client, await client.getNode(row.folder_id), within, label);
      if (fixed && deps.google.mode === "real") throw new Error(`The folder "${label}" is not set up yet: the app needs its id (docs/DEPLOY.md, "Places in the photo drive" and "Series in Event Workspaces")`);
      const save = async (v: { folder_id?: string | null; reserved_id?: string | null }) => void ok(await table().upsert({ root_id: client.root, path: key, ...v }, { onConflict: "root_id,path" }), "store semester folder");
      // Made by an earlier try whose answer got lost?
      let node = row?.reserved_id ? await client.getNode(row.reserved_id) : null;
      if (!node && series?.choice) node = await mustBeContainer(deps, client, await client.getNode(series.choice), within, label).then((id) => client.getNode(id));
      if (!node) {
        const semester = semesterMeant(name);
        // A semester may be there under another name ("WiSe_26-27"): then a person says which folder it is.
        const named = semester ? (await client.listFiles(within)).filter((f) => f.folder && semesterMeant(f.name) === semester) : await client.foldersNamed(within, name);
        if (series && named.length) throw new SeriesFolderFound(named as DriveNode[]);
        if (named.length > 1 || (named[0] && named[0].name !== name))
          throw new Error(`Drive has ${named.length > 1 ? `${named.length} folders` : "a folder"} that may be "${label}" (${named.map((n) => n.name).join(", ")}). Nothing is made or deleted until IT has set the right one (docs/DEPLOY.md, "Places in the photo drive")`);
        node = named[0] ? await client.getNode(named[0].id) : null;
      }
      if (!node) {
        const reserved = row?.reserved_id ?? (await client.newFolderId());
        await save({ folder_id: null, reserved_id: reserved });
        await claim.hold();
        node = await client.createFolder({ id: reserved, name, parentId: within, stamp: { eventId: null, kind: "container" } });
      }
      const id = await mustBeContainer(deps, client, node, within, label);
      await save({ folder_id: id, reserved_id: null });
      return id;
    });
  }
  return parent;
}

/** "WiSe_26-27" (the names before 2026-12-25) is "2026 WiSe". */
const semesterName = (name: string) => semesterMeant(name) ?? name;
/** The place of a photo folder: "WiSe_26-27/…" and "Public Events/2026 WiSe/…" are the same one. */
export const samePlace = (path: string[]): string => `${path.length > 1 ? path.at(-2) : PHOTO_AREAS.public}/${semesterName(path.at(-1) ?? "")}`;

/** The folder material is copied from: only read, and only when it is plainly that event's. */
export async function sourceFolder(deps: JobDeps, eventId: string): Promise<DriveNode | null> {
  const client = deps.google.workspaces;
  const row = ok(await deps.admin.from("event_workspaces").select("folder_id, drive_problem").eq("event_id", eventId).maybeSingle(), "source workspace");
  if (!row?.folder_id || row.drive_problem === "conflict") return null;
  const n = await client.getNode(row.folder_id);
  const right = !!n && !n.trashed && n.mimeType === DRIVE_FOLDER_MIME && (!n.stamp || (n.stamp.eventId === eventId && n.stamp.kind === "workspace")) && (await inside(client, n));
  return right ? n : null;
}

/** An error as people may read it in the event: Drive's ids lead to folders not everybody should be led to. (The job keeps it all.) */
export const shownError = (err: unknown) => (err instanceof Error ? err.message : String(err)).replace(/[A-Za-z0-9_-]{25,}/g, "…").slice(0, 500);

interface Row {
  folder_id: string | null;
  folder_url: string | null;
  /** Where it is and what it is called in Drive. */
  folder_path: string | null;
  /** The name the event asked for last: another one now means the event changed. The team may call the folder what it likes. */
  wanted_name: string | null;
  parent_id: string | null;
  reserved_id: string | null;
  replaced_ids: string[];
  allow_namesake: boolean;
  drive_problem: string | null;
  candidate_id: string | null;
  /** Photos only: the folder whose name the app wrote. */
  app_named_id?: string | null;
  /** Workspaces only. */
  series_id?: string | null;
  /** Somebody asked for the folder although the event has started. */
  asked_for?: boolean;
}
type Patch = Partial<Omit<Row, "replaced_ids" | "allow_namesake" | "drive_problem" | "candidate_id">> & { drive_problem?: DriveProblem | null; candidate_id?: string | null; candidate_url?: string | null };

/**
 * The event's folder: found, renamed, moved or – `create` – made. Call it
 * inside the folder's claim. The event is read here, not by the caller, so a
 * job from before a rename or a cancellation acts on what is true now.
 */
export async function eventFolder(deps: JobDeps, claim: Claim, eventId: string, kind: FolderKind, create = true): Promise<EventFolder> {
  const { admin } = deps;
  const client = clientOf(deps, kind);
  const event = ok(await admin.from("events").select("id, title, type, starts_at, ends_at, audience, status, source, event_categories(name), event_formats(album_type, place:drive_series(category))").eq("id", eventId).maybeSingle(), "event");
  if (!event) return { state: "none" };
  const columns = "folder_id, folder_url, folder_path, wanted_name, parent_id, reserved_id, replaced_ids, allow_namesake, drive_problem, candidate_id";
  const row: Row | null = ok(
    kind === "workspace"
      ? await admin.from("event_workspaces").select(`${columns}, series_id, asked_for`).eq("event_id", eventId).maybeSingle()
      : await admin.from("event_photo_folders").select(`${columns}, app_named_id`).eq("event_id", eventId).maybeSingle(),
    "folder"
  );
  // Two events shared this folder before 2026-12-27: held until IT verifies ownership.
  if (row?.drive_problem === "conflict" && row.candidate_id) return { state: "stopped", problem: "conflict" };
  // Only while the event still has the folder (or none) that was looked at: somebody may have decided otherwise
  // in the meantime (resolve_event_folder()), and that stands.
  const save = async (patch: Patch) => {
    const values = patch as object;
    const table = kind === "workspace" ? ("event_workspaces" as const) : ("event_photo_folders" as const);
    if (!row) ok(await admin.from(table).upsert({ event_id: eventId }, { onConflict: "event_id", ignoreDuplicates: true }), "store folder");
    const seen = { event_id: eventId, allow_namesake: row?.allow_namesake ?? false };
    const replaced = `{${(row?.replaced_ids ?? []).map((id) => JSON.stringify(id)).join(",")}}`;
    const change = (table === "event_workspaces" ? admin.from(table).update(values) : admin.from(table).update({ ...values, ...(patch.drive_problem === "no_access" ? {} : { checked_at: new Date().toISOString() }) })).match(seen).filter("replaced_ids", "eq", replaced);
    if (kind === "workspace") void (row?.series_id ? change.eq("series_id" as never, row.series_id as never) : change.is("series_id" as never, null));
    const done = ok(await (row?.folder_id ? change.eq("folder_id", row.folder_id) : change.is("folder_id", null)).select("event_id"), "store folder");
    if (!done?.length) throw new Error("The event's folder was changed while the app looked at it – looked at again");
  };
  const stop = async (problem: DriveProblem, patch: Patch = {}): Promise<EventFolder> => {
    await save({ candidate_id: null, candidate_url: null, ...patch, drive_problem: problem });
    return { state: "stopped", problem };
  };

  /** Takes place and has not started, looked at now: the job may have waited. */
  const ahead = Date.parse(event.starts_at) > Date.now() && !["completed", "cancelled", "dropped"].includes(event.status);
  const date = berlinDate(event.starts_at);
  /** Photos: audience and semester. A workspace's place is its series. */
  const place: string[] = photoFolderPath(date, event.title, event.audience).slice(0, -1);
  const end = event.ends_at && berlinDate(event.ends_at);
  const short = photoFolderName(date, event.title, end);
  // Public albums say what kind of event it was. The place as the team said it, also before there is a workspace.
  const at = kind === "photos" ? ok(await admin.from("event_workspaces").select("place:drive_series(category)").eq("event_id", eventId).maybeSingle(), "place") : null;
  const type =
    kind === "photos"
      ? albumTypeOf(
          { title: event.title, type: event.type, audience: event.audience, startsAt: event.starts_at, endsAt: event.ends_at, category: event.event_categories?.name ?? null, place: at?.place?.category ?? event.event_formats?.place?.category ?? null },
          event.event_formats?.album_type
        )
      : null;
  const name = kind === "workspace" ? editionName(date, event.title, end) : withType(short, type);
  // Named by the version before, which took the title as it is: no reason to rename while the event stays as it was.
  const plain = plainFolderName(date, event.title);
  const chosen: SeriesRow | null = row?.series_id ? ok(await admin.from("drive_series").select(SERIES).eq("id", row.series_id).single(), "series") : null;
  const stamp: DriveStamp = { eventId, kind };
  const mine = (n: DriveNode) => n.stamp?.eventId === eventId && n.stamp.kind === kind;

  /**
   * Which of these are not simply another event's own folder: somebody's, the app's for something else, a second one of
   * this event, or one whose stamp and event do not agree.
   */
  const notAnothers = async <T extends { id: string; stamp?: DriveStamp | null }>(list: T[]): Promise<T[]> => {
    if (!list.length) return [];
    const table = kind === "workspace" ? "event_workspaces" : "event_photo_folders";
    const stamped = list.flatMap((f) => (f.stamp?.eventId ? [f.stamp.eventId] : []));
    // Both ways: whose folder it is, and which one the event in the stamp has.
    const [byFolder, byEvent] = await Promise.all([
      admin.from(table).select("event_id, folder_id").in("folder_id", list.map((f) => f.id)),
      admin.from(table).select("event_id, folder_id").in("event_id", stamped).not("folder_id", "is", null),
    ]);
    const [holders, theirs] = [ok(byFolder, "other folders") ?? [], ok(byEvent, "other folders") ?? []];
    return list.filter((f) => {
      const of = holders.find((b) => b.folder_id === f.id)?.event_id;
      const has = f.stamp && theirs.find((b) => b.event_id === f.stamp!.eventId)?.folder_id;
      const owner = f.stamp ? (f.stamp.kind === kind && (!of || of === f.stamp.eventId) && (!has || has === f.id) ? f.stamp.eventId : null) : of;
      return !owner || owner === eventId;
    });
  };

  /**
   * What speaks against this folder, or null. The app writes only into a
   * workspace nobody outside the drive may open; photo folders are often shared
   * with the participants, and the app writes nothing into them – but an
   * event that is for members (now) does not go on with an album for guests.
   */
  const against = async (n: DriveNode): Promise<DriveProblem | null> => {
    if (n.mimeType !== DRIVE_FOLDER_MIME || (n.stamp && !mine(n))) return "conflict";
    // A semester's or series' folder is no event's.
    const [used, chosenFor] = await Promise.all([
      admin.from("drive_containers").select("path").eq("root_id", client.root).eq("folder_id", n.id).limit(1),
      admin.from("drive_series").select("id").eq("folder_choice", n.id).limit(1),
    ]);
    if (ok(used, "containers")?.length || ok(chosenFor, "series")?.length) return "conflict";
    if (n.trashed) return "trashed";
    if (!(await inside(client, n))) return "moved_out";
    const readers = await client.readers(n.id);
    if ((kind === "workspace" || event.audience === "members") && wider(readers, await client.readers(client.root))) return kind === "workspace" ? "shared" : "guests";
    // The workspace links the album for everybody who may open it: nobody of them may stand before a closed door.
    // (Without a workspace drive: nobody of the photo drive.)
    const linkedFrom = deps.google.workspaces.root ? deps.google.workspaces : client;
    if (kind === "photos" && wider(await linkedFrom.readers(linkedFrom.root), readers)) return "restricted";
    return null;
  };

  /** May the folder move there without anybody more or fewer getting at it? */
  const sameReaders = async (from: string, to: string) => {
    const [now, then] = await Promise.all([client.readers(from), client.readers(to)]);
    return !!now.length && now.join() === then.join();
  };

  /** A workspace that is ours: stamp and name, and its series as it was chosen – in the app, or by moving it in Drive. */
  const settleWorkspace = async (n: DriveNode): Promise<EventFolder> => {
    const at = n.parentId === client.root ? null : await seriesAt(deps, client.root, n.parentId!);
    // That series' folder is itself where it belongs, in its category: else everything stops here, before any change.
    if (at) await container(deps, client, seriesSteps(at));
    // Where the app put it (also when it could not note that any more), the choice in the app counts. Elsewhere
    // somebody moved it: then the place does. Outside the series – a semester folder of before – it is never moved.
    const placed = !!at && (row?.parent_id ? row.parent_id === n.parentId : row?.reserved_id === n.id);
    let series = at;
    let move: { from: string; to: string } | undefined;
    let note: DriveProblem | undefined;
    let candidate: DriveNode | undefined;
    // Only while the event is ahead. Else it stays, and the app notes where it is.
    if (placed && chosen && at?.id !== chosen.id && ahead) {
      try {
        const to = await container(deps, client, seriesSteps(chosen));
        if (to === n.parentId) series = chosen;
        else if (await sameReaders(n.parentId!, to)) {
          move = { from: n.parentId!, to };
          series = chosen;
        } else note = "access";
      } catch (e) {
        if (e instanceof SeriesFolderFound) {
          note = "series_folder";
          if (e.found.length === 1) candidate = e.found[0];
        } else if (e instanceof ContainerShared) note = "access";
        else throw e;
      }
    }
    const stored = row?.folder_path?.split("/") ?? null;
    // Named as in its place: "2026-10-23 Berlin" in the semester folders of before, "2026 WiSe - 2026-10-23 Berlin" in a series.
    const before = stored ? stored.length === 2 : !series;
    const asked = row?.wanted_name ?? stored?.at(-1) ?? (row?.reserved_id === n.id ? n.name : undefined);
    const same = !asked || asked === (before ? short : name) || (before && asked === plain);
    const wanted = before && !series ? (same && asked ? asked : short) : name;
    const rename = !same && n.name !== wanted;
    if (rename || move || !n.stamp) {
      await claim.hold();
      await client.patchNode(n.id, { ...(rename ? { name: wanted } : {}), ...(n.stamp ? {} : { stamp }), ...(move ? { move } : {}) });
    }
    const where = series ? [series.category, series.name] : (stored?.slice(0, -1) ?? [(n.parentId && n.parentId !== client.root && (await client.getNode(n.parentId))?.name) || "?"]);
    const path = [...where, rename ? wanted : flatName(n.name)].join("/");
    await save({
      wanted_name: wanted,
      folder_id: n.id,
      folder_url: driveFolderUrl(n.id),
      folder_path: path,
      parent_id: move?.to ?? (series ? n.parentId : (row?.parent_id ?? null)),
      // The choice stands while it waits for something.
      series_id: note ? (row?.series_id ?? null) : (series?.id ?? row?.series_id ?? null),
      reserved_id: null,
      asked_for: false,
      drive_problem: note ?? null,
      candidate_id: candidate?.id ?? null,
      candidate_url: candidate ? driveFolderUrl(candidate.id) : null,
    });
    return { state: "ok", id: n.id, url: driveFolderUrl(n.id), path, ...(note ? { note } : {}) };
  };

  /** Where an album really is: the area by its folder id, the semester, and what the folders are called. */
  const albumPlace = async (n: DriveNode) => {
    const chain: DriveNode[] = [];
    for (let at = n.parentId; at && at !== client.root && chain.length < 12; ) {
      const p = await client.getNode(at);
      if (!p) break;
      chain.unshift(p);
      at = p.parentId;
    }
    const areas = Object.values(PHOTO_AREAS) as string[];
    const known = chain.length ? (ok(await admin.from("drive_containers").select("path, folder_id").eq("root_id", client.root).or(`folder_id.in.(${chain.map((c) => JSON.stringify(c.id)).join(",")}),path.in.(${areas.map((a) => JSON.stringify(a)).join(",")})`), "photo places") ?? []) : [];
    const [top, second] = chain;
    const byId = known.find((k) => k.folder_id === top?.id)?.path;
    // By its name only where no id is set (never on real Drive).
    const area = byId ? areas.find((a) => a === byId) : deps.google.mode !== "real" ? areas.find((a) => a === top?.name && !known.some((k) => k.path === a && k.folder_id)) : undefined;
    const semesterOf = (c?: DriveNode) => (c ? (known.find((k) => k.folder_id === c.id)?.path.split("/")[1] ?? semesterMeant(c.name)) : null);
    // "WiSe_26-27/…" right at the top: the public albums of before. (Not on real Drive, where there are none, and not one the app knows from an area.)
    const old = chain.length === 1 && !area && deps.google.mode !== "real" && !known.some((k) => k.folder_id === top!.id) ? semesterOf(top) : null;
    const semester = area && chain.length === 2 ? semesterOf(second) : old;
    return { area: area ?? (old ? PHOTO_AREAS.public : null), place: semester ? [area ?? PHOTO_AREAS.public, semester] : null, names: chain.map((c) => flatName(c.name)), /** What the folder it is in was when the app used it. */ parentWas: known.find((k) => k.folder_id === n.parentId)?.path.split("/") ?? null };
  };

  /** A photo folder that is ours: its stamp, name and place as the event is now. */
  const settlePhotos = async (n: DriveNode): Promise<EventFolder> => {
    const stored = row?.folder_path?.split("/") ?? null;
    const real = await albumPlace(n);
    const right = !!real.place && samePlace(real.place) === samePlace(place);
    // Only from where the app put it; a place somebody chose by hand stays.
    const ours = row?.parent_id ? row.parent_id === n.parentId : row?.reserved_id === n.id || (!!real.place && !!stored && samePlace(stored.slice(0, -1)) === samePlace(real.place));
    const changed = !stored || samePlace(stored.slice(0, -1)) !== samePlace(place);
    // And only while that place itself is still where it was: a semester somebody moved elsewhere takes its albums along,
    // and nothing says where they belong now. Looked at before a destination is even made.
    const prior = real.parentWas ?? (stored && row?.drive_problem !== "place" ? stored.slice(0, -1) : null);
    const certain = !!real.place && !!prior && samePlace(prior) === samePlace(real.place);
    let move: { from: string; to: string } | undefined;
    let note: DriveProblem | undefined;
    if (!right && ours && changed && certain && n.parentId) {
      const to = await container(deps, client, photoSteps(place)).catch((e) => {
        if (e instanceof ContainerShared) return null;
        throw e;
      });
      if (!to || (to !== n.parentId && !(await sameReaders(n.parentId, to)))) note = "access";
      else if (to !== n.parentId) move = { from: n.parentId, to };
    }
    const asked = row?.wanted_name ?? stored?.at(-1) ?? (row?.reserved_id === n.id ? n.name : undefined);
    // Only its type is new or another one: the album follows while it takes place or is at most 14 days over, and the
    // app itself wrote its name and nobody changed that since. What people named, and albums of long ago or of the
    // previous version, stay as they are. Only the ending changes, not what an older name says before it.
    const typeOnly = !!asked && asked !== name && [short, plain].some((s) => withoutType(s) === withoutType(asked));
    const target = typeOnly ? (type ? withType(asked, type) : event.audience === "members" ? withoutType(asked) : asked) : name;
    const retype =
      typeOnly && target !== asked && n.name === asked && row?.app_named_id === n.id && RUNNING.includes(event.status) && event.source === "platform" && Date.parse(event.ends_at ?? event.starts_at) > Date.now() - 14 * 86_400_000;
    const same = !asked || asked === name || typeOnly;
    let rename = retype || (!same && n.name !== name);
    // Somebody's folder is called that already where it would be: no second one of that name. Tried again at every look.
    // Another event's own album may have the same name, as when the app makes them. That somebody once asked for a folder
    // next to such a one (allow_namesake) was about that folder and that name only.
    if (rename || move) {
      const meant = flatName(rename ? target : n.name);
      const others = (await client.listFiles(move?.to ?? n.parentId!)).filter((f) => f.folder && f.id !== n.id && flatName(f.name) === meant);
      if ((await notAnothers(others)).length) {
        move = undefined;
        rename = false;
        note = "name_taken";
      }
    }
    // Where it is, not where it should be.
    const here = move ? place : right ? (stored && samePlace(stored.slice(0, -1)) === samePlace(place) ? stored.slice(0, -1) : place) : real.names;
    // Not under its audience's area – elsewhere by hand, or the move was not possible: nothing is changed, counted or
    // linked before somebody has looked. (Links people made stay.)
    if (!move && real.area !== place[0]) return await stop("place", { folder_path: [...here, flatName(n.name)].join("/") });
    if (rename || move || !n.stamp) {
      await claim.hold();
      await client.patchNode(n.id, { ...(rename ? { name: target } : {}), ...(n.stamp ? {} : { stamp }), ...(move ? { move } : {}) });
    }
    // What the app asked for last; also when the answer to its renaming was lost the last time.
    const wanted = rename || n.name === target ? target : note === "name_taken" || (same && asked) ? asked : name;
    const named = rename || (n.name === target && row?.reserved_id === n.id) ? n.id : (row?.app_named_id ?? null);
    const path = [...here, rename ? target : flatName(n.name)].join("/");
    if (move) {
      // What it is now, not what was asked for: who may open it there is only known afterwards.
      const now = await client.getNode(n.id);
      if (!now || now.parentId !== move.to) throw new Error("The photo folder is not where the app moved it – looked at again");
      const there = await albumPlace(now);
      const problem = (await against(now)) ?? (there.place && samePlace(there.place) === samePlace(place) ? null : "place");
      if (problem) return await stop(problem, { wanted_name: wanted, app_named_id: named, folder_path: [...there.names, flatName(now.name)].join("/"), parent_id: move.to, reserved_id: null, folder_id: n.id, folder_url: driveFolderUrl(n.id) });
    }
    // The parent the app knows: kept as it was when somebody moved the folder by hand.
    const parentId = move?.to ?? row?.parent_id ?? (ours || right ? n.parentId : null);
    await save({ wanted_name: wanted, app_named_id: named, folder_id: n.id, folder_url: driveFolderUrl(n.id), folder_path: path, parent_id: parentId, reserved_id: null, drive_problem: note ?? null, candidate_id: null, candidate_url: null });
    return { state: "ok", id: n.id, url: driveFolderUrl(n.id), path, ...(note ? { note } : {}) };
  };
  const settle = kind === "workspace" ? settleWorkspace : settlePhotos;

  try {
    // On real Drive nothing is done with an album before the area of its audience is confirmed by its id.
    if (kind === "photos" && deps.google.mode === "real" && (row?.folder_id || row?.reserved_id || create)) await container(deps, client, photoSteps(place.slice(0, 1)));
    // 1. The stored id.
    if (row?.folder_id) {
      const node = await client.getNode(row.folder_id);
      if (!node) {
        await needRoot(client);
        return await stop("missing");
      }
      const problem = await against(node);
      return problem ? await stop(problem) : await settle(node);
    }
    // 2. The id reserved for it, then the stamp (a folder that was replaced on purpose does not count).
    const reserved = row?.reserved_id ? await client.getNode(row.reserved_id) : null;
    const found = reserved ? [reserved] : (await client.findStamped(stamp)).filter((n) => !row?.replaced_ids.includes(n.id));
    const judged = await Promise.all(found.map(async (n) => ({ n, problem: await against(n) })));
    const good = judged.filter((j) => !j.problem);
    if (good.length > 1) return await stop("ambiguous");
    if (good[0]) return await settle(good[0].n);
    if (judged[0]) return await stop(judged[0].problem!, { folder_id: judged[0].n.id, folder_url: driveFolderUrl(judged[0].n.id) });

    // 3. A new one.
    if (!create || !RUNNING.includes(event.status) || event.source !== "platform") return { state: "none" };
    // Long over and without an album: there may be one somebody made, under any name. A second one is made only when
    // somebody asks. (The app makes them on the day, private.schedule_photo_jobs() looks 30 days back.)
    if (kind === "photos" && !row?.reserved_id && !row?.allow_namesake && !row?.replaced_ids.length && Date.parse(event.starts_at) < Date.now() - 31 * 86_400_000) return { state: "none" };
    await needRoot(client);
    // Never guessed: the app suggests one (lib/playbook.ts loadSeriesChoice()), a person says it.
    const series = kind === "workspace" ? chosen : null;
    if (kind === "workspace" && !series) return await stop("series");
    // Afterwards no job makes one by itself, however it came about: only what somebody asked for since the start.
    if (kind === "workspace" && !ahead && !row?.asked_for) return { state: "none" };
    let parentId: string;
    try {
      parentId = await container(deps, client, series ? seriesSteps(series) : photoSteps(place));
    } catch (e) {
      if (!(e instanceof SeriesFolderFound)) throw e;
      return await stop("series_folder", e.found.length === 1 ? { candidate_id: e.found[0]!.id, candidate_url: driveFolderUrl(e.found[0]!.id) } : {});
    }
    // Also when an earlier try reserved an id: what it made would have been found above, so anything here is somebody's.
    if (!row?.allow_namesake) {
      // A folder of that name without our stamp: somebody's, unless another event has it already. In a series also
      // one that may be this run under another name: made by hand, or while the app was off.
      const there = kind === "workspace" ? (await client.listFiles(parentId)).filter((f) => f.folder && looksLikeEdition(f.name, date)) : (await client.listFiles(parentId)).filter((f) => f.folder && withoutType(f.name) === withoutType(name));
      const free = await notAnothers(there.filter((n) => n.id !== row?.reserved_id && !row?.replaced_ids.includes(n.id)));
      if (free.length) return await stop("namesake", free.length === 1 && !free[0]!.stamp ? { candidate_id: free[0]!.id, candidate_url: driveFolderUrl(free[0]!.id) } : {});
    }
    const id = ok(await admin.rpc("drive_reserve", { event: eventId, folder_kind: kind, claim: claim.key, held: claim.token, new_id: await client.newFolderId() }), "reserve folder") as string | null;
    if (!id) return { state: "none" };
    // Somebody may have said otherwise since: then nothing is made in the place of before.
    if (series) {
      const now = ok(await admin.from("event_workspaces").select("series_id").eq("event_id", eventId).maybeSingle(), "series of the event");
      if (now?.series_id !== series.id) throw new Error("The event's series was changed while the app made its folder – looked at again");
    }
    const node = await client.createFolder({ id, name, parentId, stamp });
    // Also when Drive had it already (a lost answer): it must be the one that was asked for.
    const problem = mine(node) ? await against(node) : "conflict";
    if (problem) return await stop(problem, { folder_id: node.id, folder_url: driveFolderUrl(node.id) });
    const path = [...(series ? [series.category, series.name] : place), name].join("/");
    await save({ wanted_name: name, folder_id: node.id, folder_url: driveFolderUrl(node.id), folder_path: path, parent_id: parentId, reserved_id: null, drive_problem: null, candidate_id: null, candidate_url: null, ...(kind === "workspace" ? { asked_for: false } : { app_named_id: node.id }) });
    return { state: "ok", id: node.id, url: driveFolderUrl(node.id), path };
  } catch (err) {
    if (err instanceof DriveAccessError) return await stop("no_access");
    throw err;
  }
}
