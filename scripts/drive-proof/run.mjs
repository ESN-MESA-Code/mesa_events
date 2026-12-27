// One run of the proof, from the checks to the last thing cleaned up. Google,
// the app's clients and the database come from outside: scripts/drive-proof.mjs
// passes the real ones, tests/db/driveProof.test.ts fake ones.
import { guestMark, readJournal } from "./journal.mjs";
import { redact } from "./private.mjs";
import { guarded, guestShares } from "./shares.mjs";
import { proveDrive, proveJobs } from "./steps.mjs";

const NOTHING = "Nothing was written.";

/**
 * @param input readInput()
 * @param realDrives the ids of the app's real drives
 * @param drive the calls of ./google.mjs
 * @param clientFor (folder id) => the app's Drive client with that root
 * @param database () => { admin, run(kind, eventId, more, { ws, photos }), remove() }; may throw
 * @param note (kind, id, more) writes a line of the journal (./journal.mjs)
 * @param journal the journal's text, to clean up after the run that wrote it (then nothing else is done)
 * @returns whether everything passed and is cleaned up
 */
export async function runProof({ input, realDrives, drive, clientFor, database, wider, loseNextAnswer, note, wait, say: print, journal, stopped = () => false }) {
  const say = (text) => print(redact(text));
  const problems = [];
  const problem = (what, e) => {
    problems.push(what);
    say(`  ✗ ${what}${e ? `: ${String(e?.message ?? e).slice(0, 600)}` : ""}`);
  };
  /** Somebody or something unexpected in the test drives: no more test work, and nothing goes to the bin. */
  let drifted = false;
  const both = [input.photos, input.workspaces];
  const pair = both.map((d) => d.id);

  /** The two drives are the ones that were written down. */
  const drives = async () => {
    for (const d of both) {
      if (realDrives.includes(d.id)) throw new Error("One of the drives is a real one of the app");
      if ((await drive.name(d.id)) !== d.name) throw new Error("A test drive does not have the name in the input file");
    }
  };
  /** … and exactly the people that were written down can open them. */
  const people = async (d) => {
    const list = await drive.permissions(d.id);
    if (JSON.stringify(list.map((p) => `${p.who} ${p.role}`).sort()) !== JSON.stringify(input.members)) {
      drifted = true;
      throw new Error("A test drive does not have exactly the members in the input file");
    }
    return list;
  };
  const audience = async () => {
    await drives();
    for (const d of both) await people(d);
  };
  const empty = async () => {
    for (const d of both) if ((await drive.contents(d.id, null)) !== 0) throw new Error("A test drive is not empty (its bin counts)");
  };

  const run = journal === undefined ? crypto.randomUUID() : null;
  let earlier = { run, areas: new Map(), shares: new Map(), items: new Set() };
  /** folder → { drive, made } */
  let areas = earlier.areas;
  /** What this run made in its areas, as far as Drive said so: id → drive. */
  const things = new Map();
  /** drive → the "permission id role" of its people, as verified before anything was written. */
  const people0 = new Map();

  /** A folder of this run at the top of its test drive, with this run's stamp. */
  const isArea = (n, id, driveId) => n?.id === id && n.folder && n.driveId === driveId && n.parent === driveId && n.run === earlier.run;
  /** The folder is somewhere below an area of this run, in the drive it should be in. */
  const check = async (folder, driveId) => {
    let at = folder;
    for (let i = 0; i < 10; i++) {
      const n = await drive.node(at);
      if (!n) throw new Error(`The folder ${folder} is not there, or not where this run made it`);
      if (!n.folder || n.driveId !== driveId) break;
      if (areas.has(at)) {
        if (at !== folder && areas.get(at).drive === driveId && isArea(n, at, driveId)) return;
        break;
      }
      if (!n.parent || n.parent === driveId) break;
      at = n.parent;
    }
    throw new Error(`The folder ${folder} is not one this run made in this drive`);
  };
  const sharesOf = (known) =>
    guestShares({
      drive,
      guest: input.guest,
      baseline: (id) => people0.get(id),
      check,
      note,
      wait,
      known,
      ready: lookOver,
      drift: (text) => {
        drifted = true;
        problem(text);
      },
    });
  let shares;
  let db;
  /** Still the same people, in the drives and in everything the run made so far; and nobody from outside. */
  async function lookOver() {
    await audience();
    let guests = 0;
    for (const [id, a] of areas) if (a.made) guests += await shares.look([id], a.drive);
    for (const [id, driveId] of things) guests += await shares.look([id], driveId);
    if (guests) {
      drifted = true;
      problem("The guest can open something of this run that was not shared with them");
    }
    if (drifted) throw new Error("Somebody unexpected turned up: the test ends here");
  }

  if (journal !== undefined) {
    // Everything is checked before anything is changed; one thing that does not fit, and nothing is.
    try {
      await drives();
      earlier = readJournal(journal, pair, input.guest);
      areas = earlier.areas;
      for (const d of both) people0.set(d.id, new Set((await drive.permissions(d.id)).filter((p) => input.members.includes(`${p.who} ${p.role}`)).map((p) => `${p.id} ${p.role}`)));
      for (const [id, a] of areas) {
        const n = await drive.node(id);
        if (!n && !a.made) continue;
        if (!n) throw new Error(`The folder ${id} of that run is not in Drive any more`);
        if (!isArea(n, id, a.drive)) throw new Error(`The folder ${id} is not one that run made in this drive`);
      }
      for (const [folder, s] of earlier.shares) {
        await check(folder, s.drive);
        for (const [id, made] of s.inner) {
          const n = await drive.node(id);
          if (!n && !made) continue;
          if (!n || n.parent !== folder || n.driveId !== s.drive || !n.folder) throw new Error(`The folder ${id} is not one that run made there`);
        }
      }
    } catch (e) {
      problem("Not cleaned up, and nothing was changed", e);
      return false;
    }
    // Asked again also where it was confirmed before.
    for (const s of earlier.shares.values()) s.gone = false;
    shares = sharesOf(earlier.shares);
  } else {
    shares = sharesOf();
    try {
      await audience();
      await empty();
      say("The test drives are the right ones, with the right people, and empty.");
      db = await database();
      if (stopped()) throw new Error("Stopped");
      // Again: the database took its time.
      await drives();
      for (const d of both) people0.set(d.id, new Set((await people(d)).map((p) => `${p.id} ${p.role}`)));
      await empty();
      const salt = crypto.randomUUID();
      note("run", run, { drives: pair, salt, guest: guestMark(salt, input.guest) });
    } catch (e) {
      problem(NOTHING, e);
    }
    if (!problems.length) {
      try {
        /** An area of its own in the drive: the configured folder of the app, for this run. */
        const area = async (d, name) => {
          const top = clientFor(d.id);
          const id = await top.newFolderId();
          note("area", id, { drive: d.id });
          areas.set(id, { drive: d.id, made: false });
          await top.createFolder({ id, name, parentId: d.id, stamp: { eventId: run, kind: "container" } });
          note("made", id);
          areas.get(id).made = true;
          return guarded(clientFor(id), shares.open, () => drifted, (made, sure) => {
            if (!earlier.items.has(made)) note("item", made);
            earlier.items.add(made);
            if (sure) things.set(made, d.id);
          });
        };
        const [photos, ws] = [await area(input.photos, "App proof: photos"), await area(input.workspaces, "App proof: workspaces")];
        const steps = (d, elsewhere) => ({
          wider,
          elsewhere,
          wait,
          loseNextAnswer,
          step: async (text) => {
            say(`  ✓ ${text}`);
            if (stopped()) throw new Error("Stopped");
            await lookOver();
          },
          share: (folder) => {
            if (stopped()) throw new Error("Stopped");
            return shares.share(folder, d.id);
          },
          watch: shares.watch,
          unshare: shares.unshare,
        });
        say("\nPhotos");
        await proveDrive(photos, steps(input.photos, ws.root));
        say("\nWorkspaces");
        await proveDrive(ws, steps(input.workspaces, photos.root));
        say("\nThe app's jobs");
        await proveJobs({ admin: db.admin, ws, photos, run: (kind, event, more) => db.run(kind, event, more, { ws, photos }) }, { photos: steps(input.photos), ws: steps(input.workspaces) });
      } catch (e) {
        problem("Not passed", e);
      }
    }
  }

  /** Only a folder that is this run's, looked up right before; "not there" is fine only if Drive never said it made it. */
  const bin = async (id, a) => {
    for (let i = 0; ; i++) {
      try {
        const n = await drive.node(id);
        if (!n && a.made) throw new Error("Drive says it is not there");
        if (!n) {
          // The answer got lost: it may still turn up.
          if (i < 4) throw new Error("not there yet");
          return;
        }
        if (!isArea(n, id, a.drive)) throw new Error("it is not where this run made it");
        if (!n.trashed) await drive.trash(id);
        if ((await drive.node(id))?.trashed !== true) throw new Error("Drive does not show it in the bin");
        return;
      } catch (e) {
        if (i >= 4) throw e;
        await wait(5000);
      }
    }
  };

  // First nobody from outside, then the bin.
  const left = await shares.close();
  for (const l of left) problem("The guest may still have access. Take it away by hand, or run the clean-up again", l);
  // The last look before the bin: the drives' people, and everything in the run's own folders.
  let fine = !left.length;
  if (areas.size) {
    try {
      await audience();
      for (const [id, a] of areas) {
        if (!a.made && !(await drive.node(id))) continue;
        const inside = await drive.tree(a.drive, id);
        // By id: a stamp only says that some run of the app made it.
        const foreign = inside.filter((f) => !earlier.items.has(f.id)).length;
        if (foreign) {
          drifted = true;
          problem(`${foreign} thing(s) in the folder ${id} that this run did not make, or not for certain`);
        }
        if (await shares.look([id, ...inside.map((f) => f.id)], a.drive)) throw new Error(`The guest can open something in the folder ${id}`);
      }
    } catch (e) {
      fine = false;
      problem("The test drives are not as they should be", e);
    }
  }
  if (!fine || drifted) say("  ! Nothing was put in the bin, so that somebody can look. After that, run the clean-up.");
  else for (const [id, a] of areas) await bin(id, a).catch((e) => problem(`The folder ${id} was not put in the bin`, e));
  if (db) await db.remove().catch((e) => problem("The local database was not cleaned up", e));
  if (!problems.length) {
    say("\nThe guest has no access any more, and all folders of this run are in the test drives' bins.");
    note("clean");
  }
  return !problems.length;
}
