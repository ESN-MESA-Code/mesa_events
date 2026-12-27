// `npm run proof:drive` from beginning to end on two fake drives, with the
// real jobs: it passes on a Drive that behaves, notices what does not, and in
// every case the guest is out before anything goes to the bin – or it fails.
import { describe, expect, it } from "vitest";
import { admin } from "../helpers/local";
import { proofWorld } from "../helpers/proofDrive";
import { googleClients } from "@/lib/google";
import type { MemoryDriveClient } from "@/lib/google/fakes";
import { HANDLERS } from "@/lib/jobs/handlers";

type World = ReturnType<typeof proofWorld>;
type Clients = { ws: MemoryDriveClient; photos: MemoryDriveClient };
let removed = 0;
const withJobs = (change: (c: Clients) => Clients = (c) => c, remove = async () => void removed++) => ({
  database: async () => ({
    admin,
    run: (kind: string, event_id: string, more: object = {}, clients: Clients) => {
      const { ws, photos } = change(clients);
      return HANDLERS[kind]!({ payload: { event_id, ...more } } as never, { admin, google: { ...googleClients(admin, { GOOGLE_MODE: "fake" }), mode: "real" as const, drive: photos, workspaces: ws }, env: {}, baseUrl: "http://x" });
    },
    remove,
  }),
});
const failed = (w: World) => w.said.filter((s) => s.includes("✗")).join("\n");
/** Every share was taken away, and before the first folder went to the bin. */
const orderly = (w: World) => {
  expect(w.stillShared()).toEqual([]);
  const bin = w.calls.findIndex((c) => c.startsWith("trash"));
  expect(w.calls.slice(bin).every((c) => c.startsWith("trash"))).toBe(true);
  expect(w.opened).toEqual([]);
};
/** Drive hides from the jobs, not from the proof, who may open a folder. */
const blind = (client: MemoryDriveClient) => new Proxy(client, { get: (t, k) => (k === "readers" ? async () => ["members:reader"] : Reflect.get(t, k, t)) });

describe("the proof, all of it", () => {
  it("passes: four empty folders shared one after the other, no document ever open, everything put away", async () => {
    const w = proofWorld();
    removed = 0;
    expect(await w.run(withJobs())).toBe(true);
    expect(failed(w)).toBe("");
    expect(w.said.filter((s) => s.includes("✓"))).toHaveLength(16);
    orderly(w);
    const shares = w.calls.filter((c) => !c.startsWith("trash"));
    expect(shares.map((c) => c.split(" ")[0])).toEqual(["share", "unshare", "share", "unshare", "share", "unshare", "share", "unshare"]);
    expect(w.journal.map((j) => j.kind).filter((k) => k !== "item")).toEqual(["run", "area", "made", "area", "made", ...[1, 2].flatMap(() => ["share", "grant", "inner", "made", "gone"]), ...[1, 2].flatMap(() => ["share", "grant", "gone"]), "clean"]);
    expect([...w.folders.values()].filter((f) => [w.input.photos.id, w.input.workspaces.id].includes(f.parent)).every((f) => f.trashed)).toBe(true);
    expect(removed).toBe(1);
    expect(JSON.stringify([w.said, w.journal])).not.toMatch(/@|%40/);
  });

  it("a job that would move or write for the guest: noticed, and stopped before it could", async () => {
    for (const change of [({ ws, photos }: Clients) => ({ ws, photos: blind(photos) }), ({ ws, photos }: Clients) => ({ ws: blind(ws), photos })]) {
      const w = proofWorld();
      expect(await w.run(withJobs(change))).toBe(false);
      expect(failed(w)).toMatch(/while a folder is shared with the guest/);
      orderly(w);
    }
  });

  it("access that cannot be confirmed as removed: fails, says where, and leaves the folders to be found; the clean-up ends it", async () => {
    const w = proofWorld();
    const unshare = w.drive.unshare;
    w.drive.unshare = async () => {
      throw new Error("Taking access away failed (503)");
    };
    expect(await w.run(withJobs())).toBe(false);
    expect(w.stillShared()).toHaveLength(1);
    expect(failed(w)).toContain(w.stillShared()[0]);
    expect(w.calls.some((c) => c.startsWith("trash"))).toBe(false);
    w.drive.unshare = unshare;
    expect(await w.run({ journal: w.written() })).toBe(true);
    orderly(w);
    expect(w.calls.filter((c) => c.startsWith("trash"))).toHaveLength(2);
  });

  it("an answer to a share that got lost: fails, and the grant is found and removed", async () => {
    const w = proofWorld();
    const share = w.drive.share;
    w.drive.share = async (f, g) => {
      await share(f, g);
      throw new Error("Sharing a folder: no answer");
    };
    expect(await w.run(withJobs())).toBe(false);
    orderly(w);
    expect(w.calls.filter((c) => c.startsWith("unshare"))).toHaveLength(1);
  });

  it("a clean-up that fails is a failed run: the bin, or the database", async () => {
    const bin = proofWorld();
    bin.drive.trash = async () => {
      throw new Error("Putting a folder in the bin failed (500)");
    };
    expect(await bin.run(withJobs())).toBe(false);
    expect(failed(bin)).toMatch(/not put in the bin/);
    const db = proofWorld();
    expect(await db.run(withJobs(undefined, async () => Promise.reject(new Error("still there"))))).toBe(false);
    expect(failed(db)).toMatch(/local database was not cleaned up/);
    orderly(db);
  });

  it("other drives, people or contents than written down: nothing is written – also when that changes on the way", async () => {
    const cases: Array<[(w: World) => void, RegExp]> = [
      [(w) => void (w.input.photos.name = "Photos"), /name/],
      [(w) => void delete w.people["bot@mesa.example"], /members/],
      [(w) => void w.folders.set("old", { parent: w.input.workspaces.id, name: "old", trashed: true }), /not empty/],
    ];
    for (const [change, why] of cases) {
      const w = proofWorld();
      const name = w.input.photos.name;
      w.drive.name = async (id) => (id === w.input.photos.id ? name : "TEST workspaces");
      change(w);
      const before = w.folders.size;
      expect(await w.run(withJobs())).toBe(false);
      expect(failed(w)).toMatch(why);
      expect([w.folders.size, w.docs.size, w.calls, w.journal]).toEqual([before, 0, [], []]);
    }
    const real = proofWorld();
    expect(await real.run({ ...withJobs(), realDrives: [real.input.photos.id] })).toBe(false);
    expect(real.folders.size).toBe(0);
    // Somebody joins the drive before the first share.
    const late = proofWorld();
    const make = late.clientFor;
    expect(await late.run({ ...withJobs(), clientFor: (root: string) => {
      late.people["somebody@else.example"] = "reader";
      return make(root);
    } })).toBe(false);
    expect(late.calls.filter((c) => !c.startsWith("trash"))).toEqual([]);
  });

  /** A run whose clean-up failed: two areas, one of them with a folder the guest can still open. */
  const cutOff = async () => {
    const w = proofWorld();
    const { unshare } = w.drive;
    w.drive.unshare = async () => Promise.reject(new Error("Taking access away failed (503)"));
    expect(await w.run(withJobs())).toBe(false);
    w.drive.unshare = unshare;
    w.calls.length = 0;
    w.said.length = 0;
    return w;
  };
  const state = (w: World) => JSON.stringify([[...w.folders], w.calls, w.journal]);

  it("the clean-up changes nothing when the journal does not fit: swapped, foreign or moved folders, other drives", async () => {
    type Line = Record<string, unknown>;
    const areaOf = (lines: Line[]) => lines.filter((l) => l.kind === "area");
    const cases: Array<[string, (w: World, lines: Line[]) => void, RegExp]> = [
      ["areas swapped between the drives", (_, l) => { const [a, b] = areaOf(l); [a!.drive, b!.drive] = [b!.drive, a!.drive]; }, /not one that run made in this drive/],
      ["a foreign folder in the same drive as an area", (w, l) => { w.folders.set("foreign-folder", { parent: w.input.photos.id, name: "theirs" }); l.push({ kind: "area", id: "foreign-folder", drive: w.input.photos.id }); }, /not one that run made/],
      ["a foreign folder in another drive, said to be in ours", (w, l) => { w.folders.set("foreign-folder", { parent: "drive-real-one", name: "theirs", stamp: { eventId: l[0]!.id as string, kind: "container" } }); l.push({ kind: "area", id: "foreign-folder", drive: w.input.photos.id }); }, /not one that run made/],
      ["a foreign folder as a share", (w, l) => { w.folders.set("foreign-folder", { parent: w.input.photos.id, name: "theirs", shared: ["guest:reader"] }); l.push({ kind: "share", id: "foreign-folder", drive: w.input.photos.id }); }, /not one this run made/],
      ["a share swapped to the other drive", (w, l) => { const s = l.find((x) => x.kind === "share")!; s.drive = s.drive === w.input.photos.id ? w.input.workspaces.id : w.input.photos.id; }, /not one this run made/],
      ["the area itself as a share", (w, l) => { const s = l.find((x) => x.kind === "share")!; w.folders.set("folder-new-area", { parent: w.input.photos.id, name: "x" }); s.id = "folder-new-area"; l.filter((x) => x.kind === "grant" || x.kind === "inner").forEach((x) => (x.kind === "grant" ? (x.id = s.id) : (x.folder = s.id))); }, /not one this run made/],
      ["a foreign folder inside", (w, l) => { const i = l.find((x) => x.kind === "inner")!; const made = l.find((x) => x.kind === "made" && x.id === i.id)!; w.folders.set("foreign-folder", { parent: w.input.photos.id, name: "theirs" }); i.id = made.id = "foreign-folder"; }, /not one that run made there/],
      ["another run", (_, l) => void (l[0]!.id = crypto.randomUUID()), /not one that run made/],
      ["a drive that is not in the input", (w, l) => { w.folders.set("foreign-folder", { parent: "drive-real-one", name: "theirs" }); l.push({ kind: "area", id: "foreign-folder", drive: "drive-real-one" }); }, /another drive/],
      ["an area moved elsewhere", (w, l) => void (w.folders.get(areaOf(l)[0]!.id as string)!.parent = "drive-real-one"), /not one that run made/],
      ["a shared folder moved out of its area", (w, l) => void (w.folders.get(l.find((x) => x.kind === "share")!.id as string)!.parent = w.input.photos.id), /not one this run made/],
      ["a known area that is not there", (w, l) => void w.folders.delete(areaOf(l)[1]!.id as string), /not in Drive any more/],
    ];
    for (const [what, change, why] of cases) {
      const w = await cutOff();
      const lines = structuredClone(w.journal) as Line[];
      change(w, lines);
      const before = state(w);
      expect(await w.run({ journal: lines.map((l) => `${JSON.stringify(l)}\n`).join("") }), what).toBe(false);
      expect(failed(w), what).toMatch(why);
      expect(state(w), what).toBe(before);
    }
  });

  it("the clean-up with another pair of drives in the input, or in the other order, changes nothing", async () => {
    const w = await cutOff();
    const journal = w.written();
    const before = state(w);
    const other = proofWorld();
    for (const input of [{ ...w.input, photos: w.input.workspaces, workspaces: w.input.photos }, { ...w.input, workspaces: other.input.workspaces }]) {
      w.drive.name = async (id) => [input.photos, input.workspaces].find((d) => d.id === id)?.name ?? null;
      expect(await w.run({ journal, input })).toBe(false);
      expect(failed(w)).toMatch(/other drives than in the input file/);
      expect(state(w)).toBe(before);
    }
    // And one of the real drives, whatever the journal says.
    expect(await w.run({ journal, realDrives: [w.input.photos.id] })).toBe(false);
    expect(state(w)).toBe(before);
  });

  it("the clean-up leaves other people's access alone, says so, and fails; the guest is out all the same", async () => {
    const w = await cutOff();
    const shared = w.stillShared()[0]!;
    w.folders.get(shared)!.shared!.push("stranger:writer");
    expect(await w.run({ journal: w.written() })).toBe(false);
    expect(w.stillShared()).toEqual([]);
    expect(w.folders.get(shared)!.shared).toEqual(["stranger:writer"]);
    expect(failed(w)).toMatch(/not in the input file can open/);
    expect(w.calls.filter((c) => c.startsWith("unshare")).every((c) => c.endsWith("perm-guest"))).toBe(true);
    // Everything else stays for somebody to look at; once that is done, the clean-up ends it.
    expect(w.calls.some((c) => c.startsWith("trash"))).toBe(false);
    w.folders.get(shared)!.shared = [];
    expect(await w.run({ journal: w.written() })).toBe(true);
  });

  it("the clean-up with another guest in the input changes nothing, also when the answer to the share got lost", async () => {
    const w = proofWorld();
    const { share, unshare } = w.drive;
    w.drive.share = async (f, g) => {
      await share(f, g);
      throw new Error("Sharing a folder: no answer");
    };
    w.drive.unshare = async () => Promise.reject(new Error("Taking access away failed (503)"));
    expect(await w.run(withJobs())).toBe(false);
    Object.assign(w.drive, { share, unshare });
    expect(w.journal.some((l) => l.kind === "grant")).toBe(false);
    expect(w.written()).not.toMatch(/@|guest\.person/);
    const before = state(w);
    expect(await w.run({ journal: w.written(), input: { ...w.input, guest: "somebody@else.example" } })).toBe(false);
    expect(failed(w)).toMatch(/another guest than in the input file/);
    expect(state(w)).toBe(before);
    expect(await w.run({ journal: w.written() })).toBe(true);
    expect(w.stillShared()).toEqual([]);
  });

  it("somebody or something unexpected on the way: no more shares, documents or folders, only the guest goes, and nothing to the bin", async () => {
    const shared = (w: World) => w.stillShared()[0];
    const area = (w: World) => w.journal.find((l) => l.kind === "area")!.id!;
    const cases: Array<[string, string, (w: World) => void]> = [
      ["joins the drive while a folder is shared", "grant", (w) => void (w.people["new@else.example"] = "reader")],
      ["is let into the shared folder", "grant", (w) => void w.folders.get(shared(w)!)!.shared!.push("stranger:reader")],
      ["is let into the run's own folder before the first share", "made", (w) => void (w.folders.get(area(w))!.shared = ["stranger:writer"])],
      ["is given more than before", "gone", (w) => void (w.people["bot@mesa.example"] = "organizer")],
    ];
    for (const [what, when, happens] of cases) {
      const w = proofWorld();
      let at: { size: string; calls: number } | null = null;
      const inventory = () => JSON.stringify([[...w.docs].map(([id, d]) => [id, d.html]), [...w.shortcuts.keys()]]);
      expect(await w.run({ ...withJobs(), note: (kind: string, id?: string, more: object = {}) => {
        w.journal.push({ kind, id, ...more });
        if (at || kind !== when || (when === "made" && w.journal.filter((l) => l.kind === "made").length < 2)) return;
        // Right after this the next look at who can open what finds it.
        happens(w);
        at = { size: inventory(), calls: w.calls.length };
      } }), what).toBe(false);
      expect(at, what).not.toBeNull();
      const after = w.calls.slice(at!.calls);
      expect(after.filter((c) => !c.startsWith("unshare")), what).toEqual([]);
      expect(after.every((c) => c.endsWith("perm-guest")), what).toBe(true);
      if (when !== "made") expect(inventory(), what).toBe(at!.size);
      expect(w.stillShared(), what).toEqual([]);
      expect(w.said.join("\n"), what).toMatch(/Nothing was put in the bin/);
      expect(w.said.join("\n"), what).not.toMatch(/@/);
    }
  });

  it("the guest is let into one of the run's folders between two steps: no further step, no document, and that access is not this run's to take", async () => {
    for (const where of ["area", "item"] as const) {
      const w = proofWorld();
      let docs = -1;
      let steps = 0;
      expect(await w.run({ ...withJobs(), say: (text: string) => {
        w.said.push(text);
        if (!text.includes("✓") || ++steps !== 2) return;
        w.folders.get(w.journal.find((l) => l.kind === where)!.id!)!.shared = ["guest:reader"];
        docs = w.docs.size;
      } }), where).toBe(false);
      expect(failed(w), where).toMatch(/not shared with them/);
      expect([steps, w.docs.size, w.opened], where).toEqual([2, docs, []]);
      expect(w.calls, where).toEqual([]);
      expect(w.stillShared(), where).toHaveLength(1);
    }
  });

  it("something with the app's stamp that another run made, in the run's folder: only the guest goes, the folders stay", async () => {
    for (const kind of ["folder", "doc"] as const) {
      const w = await cutOff();
      const area = w.journal.find((l) => l.kind === "area")!.id!;
      const stamp = { eventId: crypto.randomUUID(), kind: kind === "folder" ? "workspace" : "info" } as const;
      if (kind === "folder") w.folders.set("other-run-1", { parent: area, name: "2027-01-01 Other", stamp });
      else w.docs.set("other-run-1", { folder: area, name: "Event info", html: "", stamp });
      expect(await w.run({ journal: w.written() }), kind).toBe(false);
      expect(failed(w), kind).toMatch(/1 thing\(s\) in the folder .* did not make/);
      expect(w.stillShared(), kind).toEqual([]);
      expect(w.calls.length, kind).toBeGreaterThan(0);
      expect(w.calls.every((c) => c.startsWith("unshare") && c.endsWith("perm-guest")), kind).toBe(true);
      // Taken out by hand: the clean-up ends it.
      if (kind === "folder") w.folders.delete("other-run-1");
      else w.docs.delete("other-run-1");
      expect(await w.run({ journal: w.written() }), kind).toBe(true);
    }
  });

  it("a file of somebody's in the run's folders: not put in the bin with them", async () => {
    const w = proofWorld();
    const jobs = withJobs(undefined, async () => {});
    let put = false;
    expect(await w.run({ ...jobs, note: (kind: string, id?: string, more: object = {}) => {
      w.journal.push({ kind, id, ...more });
      if (kind === "made" && !put) put = !!w.files.set(id!, ["holiday.jpg"]);
    } })).toBe(false);
    expect(failed(w)).toMatch(/did not make/);
    expect(w.calls.some((c) => c.startsWith("trash"))).toBe(false);
  });

  it("cut off at any line of the journal: the clean-up ends it, also a second time", async () => {
    const full = proofWorld();
    expect(await full.run(withJobs())).toBe(true);
    const lines = full.journal.length;
    for (let n = 1; n < lines; n++) {
      const w = proofWorld();
      // From this line on nothing gets through any more, as when the machine is switched off.
      let dead = false;
      const cut = new Error("switched off");
      const alive = <T extends object>(o: T): T => new Proxy(o, { get: (t, k) => { const v = Reflect.get(t, k, t); return typeof v === "function" ? async (...a: unknown[]) => { if (dead) throw cut; return (v as (...x: unknown[]) => unknown).apply(t, a); } : v; } });
      const make = w.clientFor;
      await w.run({ ...withJobs(), drive: alive(w.drive), clientFor: (r: string) => alive(make(r)), note: (kind: string, id?: string, more: object = {}) => {
        if (dead) return;
        w.journal.push({ kind, id, ...more });
        dead = w.journal.length === n;
      } });
      expect(w.journal).toHaveLength(n);
      for (let twice = 0; twice < 2; twice++) {
        w.said.length = 0;
        expect(await w.run({ journal: w.written() }), `line ${n}: ${failed(w)}`).toBe(true);
        expect(w.stillShared()).toEqual([]);
        expect([...w.folders.values()].filter((f) => f.parent.startsWith("drive-")).every((f) => f.trashed)).toBe(true);
      }
    }
  });

  it("a folder that is known to be there and is \"not found\" when it goes to the bin: fails", async () => {
    const w = proofWorld();
    const { trash } = w.drive;
    w.drive.trash = async (id) => {
      await trash(id);
      w.folders.delete(id);
    };
    expect(await w.run(withJobs())).toBe(false);
    expect(failed(w)).toMatch(/not put in the bin: Drive says it is not there/);
  });

  it("stopped by hand: cleans up like any other failure", async () => {
    const w = proofWorld();
    let steps = 0;
    expect(await w.run({ ...withJobs(), stopped: () => steps++ > 8 })).toBe(false);
    orderly(w);
    expect(w.calls.some((c) => c.startsWith("trash"))).toBe(true);
  });
});
