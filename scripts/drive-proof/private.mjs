// What the proof is told in private, and what it never says.
import { lstatSync, readFileSync } from "node:fs";

const ADDRESS = /^[^\s@"'<>,;]+@[^\s@"'<>,;]+\.[^\s@"'<>,;]+$/;
const ID = /^[A-Za-z0-9_-]{10,}$/;

/** Every address in a text, also in a URL, becomes "<address>". */
export const redact = (text) => String(text).replace(/[^\s"'<>(),;:=&?/\\]+(@|%40)[^\s"'<>(),;:=&?/\\]+/gi, "<address>");

/**
 * The input file: { "guest", "photos": { "id", "name" }, "workspaces": { "id", "name" }, "members": { "<address>": "<role>" },
 * "production": { "photos", "workspaces", "backups" }, "retired": [] } – the last two are ids of whole shared drives.
 * Only its owner may read it. Errors never quote it.
 */
export function readInput(path, uid = process.getuid?.()) {
  let stat;
  try {
    stat = lstatSync(path);
  } catch {
    throw new Error("The input file is not there (see the top of scripts/drive-proof.mjs)");
  }
  if (!stat.isFile() || stat.mode & 0o077 || (uid !== undefined && stat.uid !== uid)) throw new Error("The input file must be a plain file that only you can read (chmod 600)");
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("The input file is not valid JSON");
  }
  const no = (what) => {
    throw new Error(`The input file: ${what}`);
  };
  const low = (s) => (typeof s === "string" && ADDRESS.test(s.trim()) ? s.trim().toLowerCase() : null);
  const guest = low(raw?.guest) ?? no('"guest" is not one address');
  const drive = (key) => {
    const d = raw[key];
    if (!ID.test(d?.id ?? "") || typeof d.name !== "string" || !d.name) no(`"${key}" needs the drive's "id" and "name"`);
    return { id: d.id, name: d.name };
  };
  const [photos, workspaces] = [drive("photos"), drive("workspaces")];
  if (photos.id === workspaces.id) no("two different test drives are needed");
  const members = Object.entries(raw.members ?? {}).map(([a, role]) => `${low(a) ?? no('"members" are addresses with their role')} ${role}`).sort();
  if (!members.length) no('"members" is empty');
  if (members.some((m) => m.startsWith(`${guest} `))) no("the guest must not be a member of the test drives");
  const production = {};
  for (const role of ["photos", "workspaces", "backups"]) production[role] = ID.test(raw.production?.[role] ?? "") ? raw.production[role] : no(`"production" needs the id of the drive of "${role}"`);
  if (!Array.isArray(raw.retired) || raw.retired.some((id) => !ID.test(id ?? ""))) no('"retired" is the list of drives that were production before ([] if there are none)');
  const real = [...Object.values(production), ...raw.retired];
  if (real.includes(photos.id) || real.includes(workspaces.id)) no("a test drive is also named as a production drive");
  return { guest, photos, workspaces, members, production, retired: raw.retired };
}
