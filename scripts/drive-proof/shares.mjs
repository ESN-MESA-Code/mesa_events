// The guest's access in the proof: noted before it is asked for, only to empty
// folders, taken away and looked for again before anything goes to the bin.
// Only the guest's own access is ever taken away; anybody else who turns up ends
// the test work and is left for a person to look at.

/** The ways to put or change a document, or to move something: closed while anything is shared. */
const WRITES = ["createDoc", "replaceDoc", "lockDoc", "createShortcut", "copyFile"];
/** `made` (id, sure): of whatever is made, a folder before (not sure) and after it, everything else after it. */
export function guarded(client, isShared, isOver = () => false, made = () => {}) {
  const refuse = (what) => {
    if (isOver()) throw new Error(`${what} after somebody unexpected turned up: stopped before anything was written`);
    if (isShared()) throw new Error(`${what} while a folder is shared with the guest: stopped before anything was written`);
  };
  return new Proxy(client, {
    get(target, key) {
      const v = Reflect.get(target, key, target);
      if (typeof v !== "function") return v;
      return async (...args) => {
        if (WRITES.includes(key)) refuse(String(key));
        if (key === "patchNode" && args[1]?.move) refuse("moving a folder");
        if (isOver() && (key === "patchNode" || key === "createFolder")) refuse(String(key));
        if (key === "createFolder") made(args[0].id, false);
        const out = await v.apply(target, args);
        if (["createFolder", "createDoc", "createShortcut", "copyFile"].includes(key)) made(out.id, true);
        return out;
      };
    },
  });
}

/**
 * @param drive the calls of ./google.mjs
 * @param guest the address
 * @param baseline (drive id) => the "permission id role" of the people written down, as verified at the start
 * @param check (folder, drive) throws unless the folder is this run's, where it should be, in the right drive
 * @param drift (text) called once for each other person who turned up; from then on nothing is shared any more
 * @param known the shares of an earlier run (readJournal().shares)
 */
export function guestShares({ drive, guest, baseline, check, note, wait, drift, ready = async () => {}, known = new Map() }) {
  /** folder → { drive, permission: the answer to the request, gone, inner: folder → whether Drive said it made it } */
  const shares = new Map(known);
  const open = () => [...shares.values()].some((s) => !s.gone);
  const reported = new Set();
  let strangers = false;

  /** The guest's entries; everybody else must be one of the drive's people. `exact`: and all of those must be there. */
  const guestIn = async (id, driveId, exact = false) => {
    const base = baseline(driveId);
    let list = await drive.permissions(id);
    const missing = () => [...base].filter((b) => !list.some((p) => b === `${p.id} ${p.role}`)).length;
    // Drive may be a little behind with a folder that is new.
    for (let i = 0; exact && missing() && i < 3; i++) {
      await wait(5000);
      list = await drive.permissions(id);
    }
    if (exact && missing()) {
      strangers = true;
      drift(`${missing()} of the drive's people cannot open ${id}, or not as written down.`);
    }
    for (const p of list) {
      const key = `${id} ${p.id} ${p.role}`;
      if (p.who === guest || base.has(`${p.id} ${p.role}`)) continue;
      strangers = true;
      if (reported.has(key)) continue;
      reported.add(key);
      drift(`Somebody who is not in the input file can open ${id} (role ${p.role}). Their access was left as it is.`);
    }
    return list.filter((p) => p.who === guest);
  };
  const goOn = () => {
    if (strangers) throw new Error("Somebody unexpected turned up: the test ends here");
  };

  /** Takes the guest's access away, until three looks in a row, inner folders included, find none. */
  async function settle(folder) {
    const s = shares.get(folder);
    let clean = 0;
    let last = "";
    // Without an answer the grant, or a folder inside, may still turn up: looked for longer.
    const wanted = () => (s.permission && [...s.inner.values()].every(Boolean) ? 3 : 12);
    for (let i = 0; i < 60 && clean < wanted(); i++) {
      if (i) await wait(5000);
      try {
        await check(folder, s.drive);
        const mine = await guestIn(folder, s.drive);
        if (s.permission && mine.some((p) => p.direct && p.id !== s.permission)) throw new Error("the guest has another access than the one this run gave");
        for (const p of mine.filter((x) => x.direct)) await drive.unshare(folder, p.id);
        let found = mine.length;
        for (const { id } of await drive.tree(s.drive, folder)) if (!s.inner.get(id)) s.inner.set(id, true);
        for (const [id, made] of s.inner) {
          // Never made after all: the one case in which "not there" is an answer.
          if (!made && !(await drive.node(id))) continue;
          found += (await guestIn(id, s.drive)).length;
        }
        clean = found ? 0 : clean + 1;
        last = found ? "the guest can still open it, or a folder in it" : "";
      } catch (e) {
        clean = 0;
        last = e.message;
      }
    }
    if (clean < wanted()) throw new Error(`The guest's access to the folder ${folder} could not be confirmed as removed: ${last}`);
    s.gone = true;
    note("gone", folder);
  }

  return {
    open,
    /** Shares an empty folder with the guest, as a reader, and waits until Drive says so. */
    async share(folder, driveId) {
      await ready();
      // It is there, and ours: an empty listing alone does not say that.
      await check(folder, driveId);
      // Whoever can open it now was not let in by this run – neither is the guest.
      const already = await guestIn(folder, driveId, true);
      goOn();
      if (already.length) throw new Error("The guest can open the folder already. Nothing was shared.");
      if ((await drive.contents(driveId, folder)) !== 0) throw new Error("The folder to share is not empty. Nothing was shared.");
      const s = { drive: driveId, permission: null, gone: false, inner: new Map() };
      note("share", folder, { drive: driveId });
      shares.set(folder, s);
      const permission = await drive.share(folder, guest);
      note("grant", folder, { permission });
      s.permission = permission;
      for (let i = 0; i < 12; i++) {
        if (i) await wait(5000);
        const mine = (await guestIn(folder, s.drive, true)).filter((p) => p.direct);
        goOn();
        if (!mine.length) continue;
        if (mine.length > 1 || mine[0].id !== permission || mine[0].role !== "reader") throw new Error("The guest did not get what was asked for: one permission, as a reader");
        return;
      }
      throw new Error("Drive does not show the guest as a reader of the folder");
    },
    /** A folder inside a shared one: noted before it is made, and once it is. */
    watch(folder, inner, made = false) {
      note(...(made ? ["made", inner] : ["inner", inner, { folder }]));
      shares.get(folder).inner.set(inner, made);
    },
    async unshare(folder) {
      await settle(folder);
      goOn();
    },
    /** Whether the guest or a stranger can open any of these. Strangers are reported. */
    async look(ids, driveId) {
      let guests = 0;
      for (const id of ids) guests += (await guestIn(id, driveId)).length;
      return guests;
    },
    /** All of them, each tried. Returns what is left. */
    async close() {
      const left = [];
      for (const [folder, s] of shares) if (!s.gone) await settle(folder).catch((e) => left.push(e.message));
      return left;
    },
  };
}
