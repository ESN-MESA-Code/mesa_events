// Two fake test drives for the proof's own tests (scripts/drive-proof/run.mjs):
// what scripts/drive-proof/google.mjs asks of Google, on the fake Drive, with a
// record of what the guest could ever open.
import { MemoryDriveClient } from "@/lib/google/fakes";
import { wider } from "@/lib/jobs/driveFolders";
import { runProof } from "../../scripts/drive-proof/run.mjs";

export const GUEST = "guest.person+proof@outside.example";
const MEMBERS = { "it@mesa.example": "organizer", "bot@mesa.example": "fileOrganizer" };
export const members = Object.entries(MEMBERS).map(([a, r]) => `${a} ${r}`).sort();

export function proofWorld() {
  const tag = crypto.randomUUID().slice(0, 8);
  const input = { guest: GUEST, photos: { id: `drive-photos-${tag}`, name: "TEST photos" }, workspaces: { id: `drive-ws-${tag}`, name: "TEST workspaces" }, members, production: { photos: "drive-real-photos", workspaces: "drive-real-ws", backups: "drive-real-backups" }, retired: ["drive-real-old"] };
  const base = new MemoryDriveClient("nowhere");
  const { folders, docs, shortcuts, files } = base;
  const said: string[] = [];
  const journal: Array<Record<string, unknown> & { kind: string; id?: string }> = [];
  const calls: string[] = [];
  /** Everything the guest could open while it was shared, besides folders. */
  const opened: string[] = [];
  let lose = false;

  const chain = (id: string) => {
    const out: string[] = [];
    for (let at: string | undefined = docs.get(id)?.folder ?? shortcuts.get(id)?.folder ?? id; at && folders.has(at); at = folders.get(at)!.parent) out.push(at);
    return out;
  };
  const look = () => {
    for (const id of [...docs.keys(), ...shortcuts.keys()]) if (chain(id).some((f) => folders.get(f)!.shared?.length)) opened.push(id);
  };
  type Access = { id: string; role: string; who: string; direct: boolean };
  /** "guest:reader" and "somebody:writer" in a folder's `shared`, as Drive would tell it. */
  const entry = (text: string, direct: boolean): Access => {
    const [who, role] = text.split(":") as [string, string];
    return { id: `perm-${who}`, role, who: who === "guest" ? GUEST : `${who}@else.example`, direct };
  };
  const top = (id: string) => (id.startsWith("drive-") ? id : (folders.get(chain(id).at(-1) ?? "")?.parent ?? null));
  /** People of the drives, by address. */
  const people: Record<string, string> = { ...MEMBERS };
  const drive = {
    node: async (id: string) => {
      const f = folders.get(id);
      return f ? { id, driveId: top(id), parent: f.parent, folder: true, trashed: chain(id).some((x) => folders.get(x)!.trashed), run: f.stamp?.kind === "container" ? (f.stamp.eventId ?? null) : null } : null;
    },
    name: async (id: string) => (id === input.photos.id ? "TEST photos" : id === input.workspaces.id ? "TEST workspaces" : null) as string | null,
    contents: async (drv: string, folder: string | null) =>
      [...folders.values()].filter((f) => f.parent === (folder ?? drv)).length + [...docs.values(), ...shortcuts.values()].filter((d) => d.folder === folder).length,
    tree: async (_drive: string, folder: string) => [
      ...[...folders].filter(([id]) => id !== folder && chain(id).includes(folder)).map(([id]) => ({ id, folder: true })),
      ...[...docs, ...shortcuts].filter(([id]) => chain(id).includes(folder)).map(([id]) => ({ id, folder: false })),
      ...[...files].filter(([f]) => chain(f).includes(folder)).flatMap(([, names]) => names.map((id) => ({ id, folder: false }))),
    ],
    permissions: async (id: string): Promise<Access[]> => {
      const at = chain(id);
      return [...Object.entries(people).map(([who, role]) => ({ id: `perm-${who.split("@")[0]}`, role, who, direct: !at.length })), ...at.flatMap((f) => (folders.get(f)!.shared ?? []).map((x) => entry(x, f === id)))];
    },
    share: async (folder: string, _guest: string) => {
      calls.push(`share ${folder}`);
      folders.get(folder)!.shared = [...(folders.get(folder)!.shared ?? []), "guest:reader"];
      look();
      return "perm-guest";
    },
    unshare: async (folder: string, permission: string) => {
      calls.push(`unshare ${folder} ${permission}`);
      folders.get(folder)!.shared = folders.get(folder)!.shared!.filter((x) => entry(x, true).id !== permission);
    },
    trash: async (id: string) => {
      calls.push(`trash ${id}`);
      folders.get(id)!.trashed = true;
    },
  };
  const clientFor = (root: string) => {
    const c = Object.assign(new MemoryDriveClient(root), { folders, docs, shortcuts, files });
    const create = c.createFolder.bind(c);
    c.createFolder = async (i) => {
      const made = await create(i);
      if (lose) {
        lose = false;
        throw new Error("the answer got lost");
      }
      return made;
    };
    for (const k of ["createDoc", "createShortcut", "copyFile", "patchNode"] as const) {
      const real = (c[k] as (...a: unknown[]) => Promise<unknown>).bind(c);
      (c as unknown as Record<string, unknown>)[k] = async (...a: unknown[]) => {
        const r = await real(...a);
        look();
        return r;
      };
    }
    return c;
  };
  const run = (over: object = {}) =>
    runProof({
      input,
      realDrives: ["a-real-drive"],
      drive,
      clientFor,
      wider,
      loseNextAnswer: () => void (lose = true),
      note: (kind: string, id?: string, more: object = {}) => void journal.push({ kind, id, ...more }),
      wait: async () => {},
      say: (text: string) => void said.push(text),
      database: async () => {
        throw new Error("no database here");
      },
      ...over,
    } as never) as Promise<boolean>;
  /** Folders of the run the guest can still open. */
  const stillShared = () => [...folders].filter(([, f]) => f.shared?.includes("guest:reader")).map(([id]) => id);
  /** The journal as it is on the disk. */
  const written = () => journal.map((l) => `${JSON.stringify(l)}\n`).join("");
  return { written, people, shortcuts, files, input, drive, clientFor, run, folders, docs, journal, calls, said, opened, stillShared };
}
