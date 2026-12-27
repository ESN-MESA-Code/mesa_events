// What a run did in Drive, one line each, written before the request it is
// about: folder and permission ids only. It is what the clean-up of a run that
// was cut off goes by, so nothing in it is believed that does not fit.
import { createHash } from "node:crypto";

const ID = /^[A-Za-z0-9_-]{8,}$/;
const RUN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Who the guest was, without the address: only good for asking whether it is the same one. */
export const guestMark = (salt, address) => createHash("sha256").update(`${salt}:${address}`).digest("hex");

/**
 * run   id, drives [photos, workspaces],     first line, once
 *       salt, guest (guestMark())
 * area  id, drive                            a folder of the run, about to be made; `made` once Drive said so
 * share id, drive                            about to be shared with the guest
 * grant id, permission                       the answer to that
 * inner id, folder                           a folder inside a shared one, about to be made; `made` as above
 * item  id                                   anything else the run made: a folder right before, a Doc, shortcut or
 *                                            copy right after (Drive gives their ids only then)
 * gone  id                                   the guest is out, looked up
 * clean                                      everything is put away
 */
export function readJournal(content, pair, guest) {
  const no = (line, why) => {
    throw new Error(`The journal does not fit (line ${line}: ${why}). Nothing was changed.`);
  };
  const lines = content.split("\n");
  if (lines.pop() !== "") no(lines.length + 1, "cut off");
  const state = { run: null, areas: new Map(), shares: new Map(), items: new Set() };
  lines.forEach((l, i) => {
    const at = i + 1;
    let j;
    try {
      j = JSON.parse(l);
    } catch {
      no(at, "not readable");
    }
    if (!j || typeof j !== "object") no(at, "not readable");
    const known = (map) => map.get(j.id) ?? no(at, "an id that was not noted before");
    if (at === 1) {
      if (j.kind !== "run" || !RUN.test(j.id ?? "")) no(at, "not the start of a run");
      if (!Array.isArray(j.drives) || j.drives.length !== 2 || j.drives.some((d, n) => d !== pair[n])) no(at, "a run on other drives than in the input file");
      if (!RUN.test(j.salt ?? "") || !/^[0-9a-f]{64}$/.test(j.guest ?? "")) no(at, "it does not say who the guest was");
      if (guestMark(j.salt, guest) !== j.guest) no(at, "a run with another guest than in the input file");
      state.run = j.id;
      return;
    }
    if (j.kind === "clean") return;
    if (!ID.test(j.id ?? "") || pair.includes(j.id)) no(at, "not the id of a folder");
    if ((j.kind === "area" || j.kind === "share") && !pair.includes(j.drive)) no(at, "another drive");
    if (j.kind === "item") return void state.items.add(j.id);
    const taken = state.areas.has(j.id) || state.shares.has(j.id) || [...state.shares.values()].some((s) => s.inner.has(j.id));
    if (["area", "share", "inner"].includes(j.kind) && taken) no(at, "an id for the second time");
    if (j.kind === "area") state.areas.set(j.id, { drive: j.drive, made: false });
    else if (j.kind === "share") state.shares.set(j.id, { drive: j.drive, permission: null, gone: false, inner: new Map() });
    else if (j.kind === "made") {
      const area = state.areas.get(j.id);
      const shared = [...state.shares.values()].find((s) => s.inner.has(j.id));
      if (area) area.made = true;
      else if (shared) shared.inner.set(j.id, true);
      else no(at, "an id that was not noted before");
    } else if (j.kind === "grant") known(state.shares).permission = ID.test(j.permission ?? "") ? j.permission : no(at, "not the id of a permission");
    else if (j.kind === "inner") (state.shares.get(j.folder) ?? no(at, "a folder that was not shared")).inner.set(j.id, false);
    else if (j.kind === "gone") known(state.shares).gone = true;
    else no(at, "unknown");
  });
  if (!state.run) no(1, "empty");
  return state;
}
