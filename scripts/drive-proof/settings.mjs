// The app's real drives, as the settings mean them and as they were written
// down. The proof needs to know them only to stay away from them.
export const FOLDERS = { photos: "DRIVE_PHOTOS_FOLDER_ID", workspaces: "DRIVE_WORKSPACES_FOLDER_ID", backups: "BACKUP_DRIVE_FOLDER_ID" };
export const NAMES = ["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_DRIVE_SUBJECT", ...Object.values(FOLDERS)];

/** From the environment or the file; where both say something, they must say the same. Errors name names, never values. */
export function readSettings(environment, file) {
  const differ = NAMES.filter((n) => environment[n] && file[n] && environment[n] !== file[n]);
  if (differ.length) throw new Error(`The environment and the settings file differ: ${differ.join(", ")}`);
  const missing = NAMES.filter((n) => !environment[n] && !file[n]);
  if (missing.length) throw new Error(`Not set: ${missing.join(", ")}`);
  return Object.fromEntries(NAMES.map((n) => [n, environment[n] || file[n]]));
}

/**
 * For each of the three: is the configured folder in the drive that was written down? Another folder of the same
 * drive is fine.
 * @param driveOf (id) => the shared drive it is in, or null
 * @returns { result: { photos: "match" | "mismatch" | "unresolved", … }, drives: every id to stay away from }
 */
export async function compareDrives({ env, input, driveOf }) {
  const result = {};
  const drives = new Set([...Object.values(input.production), ...input.retired]);
  for (const [role, name] of Object.entries(FOLDERS)) {
    drives.add(env[name]);
    const found = await driveOf(env[name]).catch(() => null);
    if (found) drives.add(found);
    result[role] = !found ? "unresolved" : found === input.production[role] ? "match" : "mismatch";
  }
  return { result, drives: [...drives] };
}
export const allMatch = (result) => Object.keys(FOLDERS).every((role) => result[role] === "match");
