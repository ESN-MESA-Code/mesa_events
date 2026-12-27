// `npm run proof:drive` without Google: what it is told in private and never
// says, who gets access to what, and that this is over before anything else.
import { chmodSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { proofGoogle } from "../../scripts/drive-proof/google.mjs";
import { guestMark, readJournal } from "../../scripts/drive-proof/journal.mjs";
import { readInput, redact } from "../../scripts/drive-proof/private.mjs";
import { guarded, guestShares } from "../../scripts/drive-proof/shares.mjs";
import { allMatch, compareDrives, readSettings } from "../../scripts/drive-proof/settings.mjs";
import { proveDrive } from "../../scripts/drive-proof/steps.mjs";
import { MemoryDriveClient } from "@/lib/google/fakes";
import { wider } from "@/lib/jobs/driveFolders";
import { GUEST, proofWorld } from "../helpers/proofDrive";

describe("the private input", () => {
  const dir = mkdtempSync(join(tmpdir(), "mesa-proof-test-"));
  const good = { guest: GUEST, photos: { id: "0AAAAAAAAAAAA", name: "P" }, workspaces: { id: "0BBBBBBBBBBBB", name: "W" }, members: { "It@mesa.example": "organizer" }, production: { photos: "0CCCCCCCCCCCC", workspaces: "0DDDDDDDDDDDD", backups: "0EEEEEEEEEEEE" }, retired: ["0FFFFFFFFFFFF"] };
  const file = (content: unknown, mode = 0o600) => {
    const p = join(dir, `${crypto.randomUUID()}.json`);
    writeFileSync(p, typeof content === "string" ? content : JSON.stringify(content));
    chmodSync(p, mode);
    return p;
  };
  const why = (p: string, uid?: number) => {
    try {
      readInput(p, uid);
    } catch (e) {
      return (e as Error).message;
    }
    return "";
  };

  it("is read only from a plain file that is the user's alone", () => {
    expect(readInput(file(good))).toMatchObject({ guest: GUEST, members: ["it@mesa.example organizer"] });
    for (const mode of [0o644, 0o640, 0o604, 0o620]) expect(why(file(good, mode))).toMatch(/only you can read/);
    const link = join(dir, "link.json");
    symlinkSync(file(good), link);
    expect(why(link)).toMatch(/plain file/);
    expect(why(file(good), 12345678)).toMatch(/only you/);
    expect(why(join(dir, "none"))).toMatch(/not there/);
  });

  it("is refused when something is off, without being quoted", () => {
    for (const bad of [`{"guest": "${GUEST}" oops`, { ...good, guest: `${GUEST}, ${GUEST}` }, { ...good, photos: { id: "x", name: GUEST } }, { ...good, workspaces: good.photos }, { ...good, members: {} }, { ...good, members: { [GUEST.toUpperCase()]: "reader" } }, { ...good, production: undefined }, { ...good, production: { ...good.production, backups: GUEST } }, { ...good, retired: undefined }, { ...good, retired: [GUEST] }, { ...good, retired: [good.photos.id] }, { ...good, production: { ...good.production, photos: good.workspaces.id } }]) {
      expect(why(file(bad))).not.toBe("");
      expect(why(file(bad)).toLowerCase()).not.toContain("guest.person");
    }
  });

  it("addresses never get out, in any spelling", () => {
    for (const t of [GUEST, `"${GUEST}"`, `<${GUEST}>`, `x?email=${encodeURIComponent(GUEST)}&y`, `{"emailAddress":"${GUEST}"}`, GUEST.toUpperCase(), `mail:${GUEST}.`]) {
      expect(redact(`a ${t} b`).toLowerCase()).not.toMatch(/guest|outside|@|%40/);
      expect(redact(`a ${t} b`)).toMatch(/^a .*<address>.* b$/);
    }
  });

  it("Google's own words about a failed share are not passed on", async () => {
    const answers = (status: number, body: unknown) => proofGoogle(async () => "t", (async () => new Response(JSON.stringify(body), { status })) as typeof fetch);
    const google = answers(400, { error: { message: `The address ${GUEST} is invalid`, errors: [{ reason: "invalidSharingRequest", message: GUEST }] } });
    await expect(google.share("f", GUEST)).rejects.toThrow(/^Sharing a folder failed \(400, invalidSharingRequest\)$/);
    await expect(answers(403, { error: { errors: [{ reason: `no ${GUEST}` }] } }).share("f", GUEST)).rejects.toThrow(/^Sharing a folder failed \(403\)$/);
    const broken = proofGoogle(async () => "t", (async () => Promise.reject(new Error(GUEST))) as typeof fetch);
    await expect(broken.share("f", GUEST)).rejects.toThrow(/^Sharing a folder: no answer$/);
  });
});

describe("the settings", () => {
  const input = { production: { photos: "drive-p", workspaces: "drive-w", backups: "drive-b" }, retired: ["drive-old"] };
  const env = { DRIVE_PHOTOS_FOLDER_ID: "folder-p", DRIVE_WORKSPACES_FOLDER_ID: "drive-w", BACKUP_DRIVE_FOLDER_ID: "folder-b" };
  const where: Record<string, string> = { "folder-p": "drive-p", "drive-w": "drive-w", "folder-b": "drive-b", "folder-old": "drive-old" };
  const compare = (more: object = {}, driveOf = async (id: string) => where[id] ?? null) => compareDrives({ env: { ...env, ...more }, input, driveOf });

  it("each configured folder is in the drive written down; another folder of that drive is fine", async () => {
    const { result, drives } = await compare();
    expect(result).toEqual({ photos: "match", workspaces: "match", backups: "match" });
    expect(allMatch(result)).toBe(true);
    expect(drives.sort()).toEqual(["drive-b", "drive-old", "drive-p", "drive-w", "folder-b", "folder-p"]);
  });

  it("the old drive, two mixed up, not there, or no answer: said per drive, no match, and all of them stay out of bounds", async () => {
    const old = await compare({ DRIVE_PHOTOS_FOLDER_ID: "folder-old" });
    expect(old.result).toEqual({ photos: "mismatch", workspaces: "match", backups: "match" });
    expect(old.drives).toEqual(expect.arrayContaining(["drive-old", "drive-p"]));
    expect((await compare({ DRIVE_PHOTOS_FOLDER_ID: "folder-b", BACKUP_DRIVE_FOLDER_ID: "folder-p" })).result).toEqual({ photos: "mismatch", workspaces: "match", backups: "mismatch" });
    expect((await compare({ BACKUP_DRIVE_FOLDER_ID: "nowhere" })).result.backups).toBe("unresolved");
    const down = await compare({}, async () => Promise.reject(new Error("folder-p")));
    expect(down.result).toEqual({ photos: "unresolved", workspaces: "unresolved", backups: "unresolved" });
    for (const r of [old.result, down.result]) expect(allMatch(r)).toBe(false);
    expect(allMatch({})).toBe(false);
  });

  it("nothing is overridden: environment and file must agree, and errors name no value", () => {
    const all = { GOOGLE_SERVICE_ACCOUNT_EMAIL: "sa@x.example", GOOGLE_DRIVE_SUBJECT: "bot@x.example", ...env };
    expect(readSettings({}, all)).toEqual(all);
    expect(readSettings({ ...all, OTHER: "x" }, { DRIVE_PHOTOS_FOLDER_ID: "folder-p" })).toEqual(all);
    expect(() => readSettings({ DRIVE_PHOTOS_FOLDER_ID: "folder-new" }, all)).toThrow(/^The environment and the settings file differ: DRIVE_PHOTOS_FOLDER_ID$/);
    expect(() => readSettings({}, { ...all, BACKUP_DRIVE_FOLDER_ID: "" })).toThrow(/^Not set: BACKUP_DRIVE_FOLDER_ID$/);
  });
});

describe("the calls to Google", () => {
  const google = (...answers: Array<unknown | { status: number; body: string }>) => {
    const asked: Array<{ url: string; init: RequestInit }> = [];
    const client = proofGoogle(async () => "t", (async (url: string, init: RequestInit) => {
      asked.push({ url: decodeURIComponent(url), init });
      const a = answers.shift() as { status?: number; body?: string };
      return typeof a?.status === "number" ? new Response(a.status === 204 ? null : (a.body ?? "{}"), { status: a.status }) : new Response(JSON.stringify(a));
    }) as typeof fetch);
    return { client, asked };
  };
  const none = { files: [], incompleteSearch: false };
  const file = (id: string, trashed = false, more: object = { mimeType: "text/plain" }) => ({ files: [{ id, trashed, ...more }], incompleteSearch: false });

  it("a reader, without an e-mail, the address only in the body", async () => {
    const { client, asked } = google({ id: "p1" });
    expect(await client.share("f", GUEST)).toBe("p1");
    expect(asked[0]!.url).toContain("sendNotificationEmail=false");
    expect(asked[0]!.url).not.toContain("guest");
    expect(JSON.parse(String(asked[0]!.init.body))).toEqual({ type: "user", role: "reader", emailAddress: GUEST });
  });

  it("what is in a folder: the bin asked for on its own, every page", async () => {
    const { client, asked } = google({ ...file("a"), nextPageToken: "n" }, file("b"), none);
    expect(await client.contents("d", "f")).toBe(2);
    expect(asked.map((a) => /q='f' in parents and trashed = (\w+)/.exec(a.url)?.[1])).toEqual(["false", "false", "true"]);
    expect(asked[1]!.url).toContain("pageToken=n");
    // Only in the bin: not empty.
    expect(await google(none, file("old", true)).client.contents("d", null)).toBe(1);
    expect(await google(none, none).client.contents("d", null)).toBe(0);
    // All that is inside, one of them in the bin.
    const dir = { mimeType: "application/vnd.google-apps.folder" };
    expect(await google(file("x", false, dir), file("y", true, dir), none, none, file("z"), none).client.tree("d", "f")).toEqual([{ id: "x", folder: true }, { id: "y", folder: true }, { id: "z", folder: false }]);
  });

  it("half an answer, or one that cannot be read, is never \"empty\"", async () => {
    for (const bad of [{}, { files: [] }, { files: [], incompleteSearch: true }, { incompleteSearch: false }, { files: null, incompleteSearch: false }, { files: [{}], incompleteSearch: false }, file("a", true), file("a", false, {}), { ...none, nextPageToken: 7 }, { ...none, nextPageToken: "" }, [], { status: 200, body: "<html>" }, { status: 200, body: "" }, { status: 404 }, { status: 500 }])
      await expect(google(bad, none).client.contents("d", "f"), JSON.stringify(bad)).rejects.toThrow();
    // The second question fails, or the pages go round in circles.
    await expect(google(none, { status: 500 }).client.contents("d", "f")).rejects.toThrow();
    await expect(google({ ...none, nextPageToken: "n" }, { ...none, nextPageToken: "n" }).client.contents("d", "f")).rejects.toThrow(/cannot be read/);
    for (const bad of [{}, { permissions: null }, { permissions: [{ id: "a", type: "user", role: "reader" }] }, { permissions: [{ id: "a", type: "group" }] }, { status: 404 }, { status: 200, body: "no" }]) await expect(google(bad).client.permissions("f"), JSON.stringify(bad)).rejects.toThrow();
    await expect(google({}).client.share("f", GUEST)).rejects.toThrow(/cannot be read/);
    await expect(google({ id: "f" }).client.node("f")).rejects.toThrow(/cannot be read/);
    await expect(google({ id: "other", mimeType: "x", trashed: false }).client.node("f")).rejects.toThrow(/cannot be read/);
  });

  it("told to wait: a question is asked again, a change is not", async () => {
    const busy = { status: 403, body: JSON.stringify({ error: { errors: [{ reason: "rateLimitExceeded" }] } }) };
    const asked: string[] = [];
    const client = (...answers: Array<{ status: number; body?: string }>) => proofGoogle(async () => "t", (async (_url: string, init: RequestInit) => {
      asked.push(init.method!);
      const a = answers.shift()!;
      return new Response(a.body ?? "{}", { status: a.status });
    }) as typeof fetch, async () => {});
    const fine = { status: 200, body: JSON.stringify({ permissions: [] }) };
    expect(await client(busy, { status: 429 }, fine).permissions("f")).toEqual([]);
    await expect(client(busy, busy, busy, busy, fine).permissions("f")).rejects.toThrow(/403, rateLimitExceeded/);
    asked.length = 0;
    await expect(client(busy, fine).share("f", GUEST)).rejects.toThrow(/403/);
    expect(asked).toEqual(["POST"]);
  });

  it("who, and whether by themselves", async () => {
    const { client } = google({ permissions: [{ id: "a", type: "user", emailAddress: "A@x.example", role: "reader", permissionDetails: [{ inherited: true }] }, { id: "b", type: "group", emailAddress: "g@x.example", role: "writer", permissionDetails: [{ inherited: false }] }, { id: "c", type: "anyone", role: "reader" }] });
    expect(await client.permissions("f")).toEqual([{ id: "a", role: "reader", who: "a@x.example", direct: false }, { id: "b", role: "writer", who: "group", direct: true }, { id: "c", role: "reader", who: "anyone", direct: true }]);
  });

  it("the bin: \"not found\" and \"done\" without the bin are errors", async () => {
    await google({ id: "f", trashed: true }).client.trash("f");
    for (const bad of [{ status: 404 }, { id: "f", trashed: false }, { id: "other", trashed: true }, {}]) await expect(google(bad).client.trash("f")).rejects.toThrow();
    await google({ status: 204 }).client.unshare("f", "p");
    expect(await google({ status: 404 }).client.node("f")).toBeNull();
  });
});

describe("the journal", () => {
  const [run, pair] = ["11111111-2222-4333-8444-555555555555", ["drive-one", "drive-two"]];
  const line = (...l: object[]) => l.map((x) => `${JSON.stringify(x)}\n`).join("");
  const salt = "99999999-2222-4333-8444-555555555555";
  const start = { kind: "run", id: run, drives: pair, salt, guest: guestMark(salt, GUEST) };
  const area = { kind: "area", id: "folder-a", drive: "drive-one" };
  const share = { kind: "share", id: "folder-s", drive: "drive-one" };

  it("says what was made, shared and answered", () => {
    const j = readJournal(line(start, area, { kind: "made", id: "folder-a" }, share, { kind: "grant", id: "folder-s", permission: "perm-guest" }, { kind: "inner", id: "folder-i", folder: "folder-s" }, { kind: "made", id: "folder-i" }, { kind: "gone", id: "folder-s" }), pair, GUEST);
    expect(readJournal(line(start, { kind: "item", id: "folder-x" }, { kind: "item", id: "folder-x" }), pair, GUEST).items).toEqual(new Set(["folder-x"]));
    expect(j).toEqual({ run, items: new Set(), areas: new Map([["folder-a", { drive: "drive-one", made: true }]]), shares: new Map([["folder-s", { drive: "drive-one", permission: "perm-guest", gone: true, inner: new Map([["folder-i", true]]) }]]) });
  });

  it("is refused as a whole when one line does not fit", () => {
    const cases: Array<[string, RegExp]> = [
      ["", /cut off|empty/],
      ["\n", /not readable/],
      [line(area), /start of a run/],
      [line({ ...start, drives: ["drive-two", "drive-one"] }), /other drives/],
      [line({ ...start, drives: ["drive-one", "drive-three"] }), /other drives/],
      [line({ kind: "run", id: run }), /other drives/],
      [line({ kind: "run", id: run, drives: pair }), /who the guest was/],
      [line({ ...start, guest: guestMark(salt, "somebody@else.example") }), /another guest/],
      [line({ ...start, salt: run }), /another guest/],
      [line(start, { ...area, drive: "drive-real" }), /another drive/],
      [line(start, { ...share, drive: undefined }), /another drive/],
      [line(start, { ...area, id: "drive-two" }), /not the id/],
      [line(start, { ...area, id: "../x?y=1" }), /not the id/],
      [line(start, area, { ...share, id: "folder-a" }), /second time/],
      [line(start, { kind: "gone", id: "folder-s" }), /not noted before/],
      [line(start, { kind: "inner", id: "folder-i", folder: "folder-s" }), /not shared/],
      [line(start, { kind: "surprise", id: "folder-s" }), /unknown/],
      [line(start, start), /./],
      [line(start) + JSON.stringify(area), /cut off/],
    ];
    for (const [text, why] of cases) expect(() => readJournal(text, pair, GUEST), text).toThrow(why);
  });
});

describe("the guest's access", () => {
  const setUp = async () => {
    const w = proofWorld();
    const id = w.input.photos.id;
    w.folders.set("folder-box", { parent: id, name: "box" });
    const notes: string[] = [];
    const drifts: string[] = [];
    const base = new Set((await w.drive.permissions(id)).map((p) => `${p.id} ${p.role}`));
    const shares = guestShares({ drive: w.drive, guest: GUEST, baseline: () => base, check: async () => {}, drift: (t: string) => void drifts.push(t), note: (k: string, i: string, more: object = {}) => void notes.push(`${k} ${i}${Object.values(more).map((v) => ` ${v}`).join("")}`), wait: async () => {} });
    return { ...w, id, notes, drifts, shares };
  };

  it("noted before it is asked for, only for an empty folder, and nothing can be written meanwhile", async () => {
    const w = await setUp();
    const { shares } = w;
    const give = w.drive.share;
    w.drive.share = async (f, g) => {
      expect(w.notes).toEqual([`share folder-bare ${w.id}`]);
      return give(f, g);
    };
    const client = guarded(w.clientFor(w.id), shares.open) as MemoryDriveClient;
    const doc = await client.createDoc("folder-box", "Doc", "", { eventId: "e", kind: "info" });
    await expect(shares.share("folder-box", w.id)).rejects.toThrow(/not empty/);
    expect([w.notes, w.calls]).toEqual([[], []]);
    w.folders.set("folder-bare", { parent: w.id, name: "bare" });
    await shares.share("folder-bare", w.id);
    for (const write of [() => client.createDoc("folder-bare", "x", "", { eventId: "e", kind: "info" }), () => client.replaceDoc(doc.id, "x", { eventId: "e", kind: "info" }), () => client.copyFile(doc.id, "folder-bare", { eventId: "e", kind: "copy" }), () => client.createShortcut("folder-bare", "x", "y", { eventId: "e", kind: "photos_link" }), () => client.patchNode("folder-box", { move: { from: "a", to: "folder-bare" } })])
      await expect(write()).rejects.toThrow(/while a folder is shared/);
    shares.watch("folder-bare", "folder-inner");
    await client.createFolder({ id: "folder-inner", name: "inner", parentId: "folder-bare", stamp: { eventId: null, kind: "container" } });
    shares.watch("folder-bare", "folder-inner", true);
    await shares.unshare("folder-bare");
    expect(shares.open()).toBe(false);
    expect(w.notes).toEqual([`share folder-bare ${w.id}`, "grant folder-bare perm-guest", "inner folder-inner folder-bare", "made folder-inner", "gone folder-bare"]);
    await client.replaceDoc(doc.id, "x", { eventId: "e", kind: "info" });
    expect([w.opened, w.drifts]).toEqual([[], []]);
  });

  it("an answer that got lost, a grant that shows late, a removal that needs several tries", async () => {
    const w = await setUp();
    const give = w.drive.share;
    w.drive.share = async () => {
      throw new Error("Sharing a folder: no answer");
    };
    let looks = 0;
    const list = w.drive.permissions;
    w.drive.permissions = async (id) => {
      // Drive did it after all, and shows it only later.
      if (id === "folder-box" && ++looks === 8) await give("folder-box", GUEST);
      return list(id);
    };
    let tries = 0;
    const remove = w.drive.unshare;
    w.drive.unshare = async (f, p) => {
      if (++tries < 3) throw new Error("Taking access away failed (503)");
      return remove(f, p);
    };
    await expect(w.shares.share("folder-box", w.id)).rejects.toThrow(/no answer/);
    expect(w.shares.open()).toBe(true);
    expect(await w.shares.close()).toEqual([]);
    expect(tries).toBe(3);
    expect(w.stillShared()).toEqual([]);
  });

  it("somebody else's access stays, and is reported; a member who left does not turn the others into strangers", async () => {
    const w = await setUp();
    await w.shares.share("folder-box", w.id);
    w.folders.get("folder-box")!.shared!.push("stranger:writer");
    delete w.people["it@mesa.example"];
    w.people["bot@mesa.example"] = "fileOrganizer";
    await expect(w.shares.unshare("folder-box")).rejects.toThrow(/unexpected/);
    expect(w.folders.get("folder-box")!.shared).toEqual(["stranger:writer"]);
    expect(w.shares.open()).toBe(false);
    expect(w.calls.filter((c) => c.startsWith("unshare"))).toEqual(["unshare folder-box perm-guest"]);
    expect(w.drifts).toHaveLength(1);
    expect(w.drifts[0]).toMatch(/folder-box \(role writer\)/);
    // From then on nothing is shared any more, not even a folder nobody else can open.
    w.folders.set("folder-bare", { parent: w.id, name: "bare" });
    await expect(w.shares.share("folder-bare", w.id)).rejects.toThrow(/unexpected/);
    expect(w.calls.filter((c) => c.startsWith("share"))).toHaveLength(1);
  });

  it("who can open a folder before it is shared was not let in by this run: nothing is shared, and nobody's access is touched", async () => {
    for (const [there, why, drifts] of [["guest:writer", /can open the folder already/, 0], ["stranger:reader", /unexpected/, 1]] as const) {
      const w = await setUp();
      w.folders.get("folder-box")!.shared = [there];
      await expect(w.shares.share("folder-box", w.id)).rejects.toThrow(why);
      expect(await w.shares.close()).toEqual([]);
      expect([w.folders.get("folder-box")!.shared, w.calls, w.notes, w.drifts.length]).toEqual([[there], [], [], drifts]);
    }
    // One of the drive's people is missing there, or can do less: not the folder it should be.
    for (const change of [(list: Array<{ who: string; role: string }>) => list.filter((p) => !p.who.startsWith("it@")), (list: Array<{ who: string; role: string }>) => list.map((p) => (p.who.startsWith("it@") ? { ...p, role: "reader" } : p))]) {
      const w = await setUp();
      const list = w.drive.permissions;
      w.drive.permissions = async (id) => (id === "folder-box" ? (change(await list(id)) as Awaited<ReturnType<typeof list>>) : list(id));
      await expect(w.shares.share("folder-box", w.id)).rejects.toThrow(/unexpected/);
      expect([w.calls, w.notes]).toEqual([[], []]);
      expect(w.drifts.join()).toMatch(/1 of the drive's people cannot open/);
    }
    // Only a little behind: fine.
    const late = await setUp();
    const list = late.drive.permissions;
    let looks = 0;
    late.drive.permissions = async (id) => (id === "folder-box" && ++looks < 3 ? [] : list(id));
    await late.shares.share("folder-box", late.id);
    // A member who can do more than written down is one, too.
    const w = await setUp();
    w.people["bot@mesa.example"] = "organizer";
    await expect(w.shares.share("folder-box", w.id)).rejects.toThrow(/unexpected/);
  });

  it("the guest must turn up as a reader, by the permission Drive named", async () => {
    for (const [given, why] of [["guest:writer", /as a reader/], ["", /does not show the guest/]] as const) {
      const w = await setUp();
      w.drive.share = async (f) => {
        w.folders.get(f)!.shared = given ? [given] : [];
        return "perm-guest";
      };
      await expect(w.shares.share("folder-box", w.id)).rejects.toThrow(why);
      expect(await w.shares.close()).toEqual([]);
      expect(w.folders.get("folder-box")!.shared).toEqual([]);
    }
    const w = await setUp();
    w.drive.share = async (f) => {
      w.folders.get(f)!.shared = ["guest:reader"];
      return "perm-other";
    };
    await expect(w.shares.share("folder-box", w.id)).rejects.toThrow(/one permission/);
  });

  it("not confirmed as removed – refused, still inherited inside, a folder inside that cannot be read, no answer – is a failure", async () => {
    type W = Awaited<ReturnType<typeof setUp>>;
    const breaks: Array<(w: W) => void> = [
      (w) => void (w.drive.unshare = async () => {}),
      (w) => {
        const list = w.drive.permissions;
        w.folders.set("folder-inner", { parent: "folder-box", name: "inner" });
        w.drive.permissions = async (id) => (id === "folder-inner" ? [{ id: "perm-guest", role: "reader", who: GUEST, direct: false }] : list(id));
      },
      (w) => {
        const list = w.drive.permissions;
        // Known from the run, and Drive does not say who may open it.
        w.shares.watch("folder-box", "folder-inner", true);
        w.drive.permissions = async (id) => (id === "folder-inner" ? Promise.reject(new Error("it is not there")) : list(id));
      },
      (w) => void (w.drive.tree = async () => Promise.reject(new Error("cannot be read"))),
      (w) => void (w.drive.permissions = async () => Promise.reject(new Error("cannot be read"))),
    ];
    for (const breakIt of breaks) {
      const w = await setUp();
      await w.shares.share("folder-box", w.id);
      breakIt(w);
      expect((await w.shares.close())[0]).toMatch(/could not be confirmed/);
      expect(w.shares.open()).toBe(true);
      expect(w.notes.some((n) => n.startsWith("gone"))).toBe(false);
    }
  });
});

describe("the steps on one drive", () => {
  const prove = async (drive: MemoryDriveClient) => {
    const steps: string[] = [];
    await proveDrive(drive, {
      wider,
      elsewhere: "a-folder-in-another-drive",
      step: (s: string) => void steps.push(s),
      wait: async () => drive.settleListings(),
      loseNextAnswer: () => void (drive.loseNextAnswer = true),
      share: async (id: string) => void (drive.folders.get(id)!.shared = ["guest:reader"]),
      watch: () => {},
      unshare: async (id: string) => void (drive.folders.get(id)!.shared = []),
    });
    return steps;
  };

  it("pass on a Drive that behaves, lagging listings included", async () => {
    const drive = new MemoryDriveClient();
    drive.lagging = true;
    expect(await prove(drive)).toHaveLength(6);
  });

  it("fail when permissions cannot be read, or a retry makes a second folder", async () => {
    const silent = new MemoryDriveClient();
    silent.readers = async () => [];
    await expect(prove(silent)).rejects.toThrow(/does not say who/);
    const twice = new MemoryDriveClient();
    const create = twice.createFolder.bind(twice);
    twice.createFolder = async (i) => create({ ...i, id: `${i.id}-${crypto.randomUUID()}` });
    await expect(prove(twice)).rejects.toThrow();
  });
});
