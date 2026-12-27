// The reviewed folder ids against what is in Drive now. Only reads. Says names, never ids.

const AREAS = ["Public Events", "Internal Events"];
const CATEGORIES = ["Network Events", "Internal Events", "Weekend Trips", "Hikes", "Day Trips", "Local Events"];
/** "2026 WiSe" as a number that grows with time. */
const order = (semester) => Number(semester.slice(0, 4)) * 2 + (semester.endsWith("WiSe") ? 1 : 0);

/**
 * @param list { drive, categories: { name: id }, series: [{ category, name, folder_id }], photos_drive, photos: { "Public Events/2026 WiSe": id } }
 * @param o.workspaces, o.photos the two drives (lib/google DriveClient), at the folders the app is set to
 * @param o.semesterMeant lib/photos.ts
 * @param o.wider lib/jobs/driveFolders.ts
 * @param o.current the semester of today: albums are made for this one and later ones, so these have to be certain
 * Returns wrong and notes, one line each: `wrong` has to be put right first; `notes` are semesters of long ago the app
 *   makes nothing in until somebody sets the folder (its photo job stops by itself)
 */
export async function checkPlaces(list, { workspaces, photos, semesterMeant, wider, current }) {
  const wrong = [];
  const notes = [];
  if (list.drive !== workspaces.root) wrong.push("The list is for another workspace drive than the settings");
  if (list.photos_drive !== photos.root) wrong.push("The list is for another photo drive than the settings");
  if (wrong.length) return { wrong, notes };

  // One folder is one place.
  const all = [...Object.entries(list.categories), ...list.series.map((s) => [`${s.category} / ${s.name}`, s.folder_id]), ...Object.entries(list.photos).map(([k, id]) => [`Photos: ${k}`, id])];
  for (const [i, [label, id]] of all.entries()) {
    const first = all.findIndex(([, x]) => x === id);
    if (first < i) wrong.push(`${label} has the same folder as ${all[first][0]}`);
  }
  for (const c of CATEGORIES) if (!list.categories[c]) wrong.push(`${c} is not on the list`);
  for (const s of list.series) if (!list.categories[s.category]) wrong.push(`${s.category} / ${s.name}: no such category`);

  const place = async (client, id, within, label, name) => {
    const n = id ? await client.getNode(id) : null;
    const why = !n ? "is not there, or the app may not see it" : n.trashed ? "is in the bin" : n.mimeType !== "application/vnd.google-apps.folder" ? "is no folder" : n.parentId !== within ? "lies somewhere else" : null;
    if (why) wrong.push(`${label} ${why}`);
    // Two ids may have changed places: the folder has to be called as on the list. Which of the two is wrong, a person says.
    else if (name && n.name !== name) wrong.push(`${label}: the folder on the list is called "${n.name}"`);
    return why ? null : n;
  };
  for (const [name, id] of Object.entries(list.categories)) await place(workspaces, id, workspaces.root, name, name);
  for (const s of list.series) await place(workspaces, s.folder_id, list.categories[s.category], `${s.category} / ${s.name}`, s.name);

  const top = await photos.listFiles(photos.root);
  for (const area of AREAS) {
    const id = list.photos[area];
    if (!id) {
      wrong.push(`Photos: ${area} is not on the list`);
      continue;
    }
    const node = await place(photos, id, photos.root, `Photos: ${area}`, area);
    if (!node) continue;
    if (top.some((f) => f.folder && f.name === area && f.id !== id)) wrong.push(`Photos: there is a second folder "${area}"`);
    const there = new Map();
    for (const f of await photos.listFiles(id)) {
      const semester = f.folder && semesterMeant(f.name);
      if (semester) there.set(semester, [...(there.get(semester) ?? []), f]);
    }
    for (const [semester, found] of there) {
      const key = `${area}/${semester}`;
      const say = (text) => (order(semester) >= order(current) ? wrong : notes).push(`${key}${text}`);
      if (found.length > 1) say(`: ${found.length} folders (${found.map((f) => f.name).join(", ")})`);
      // Now and later also under the app's own name: which folder it is should not depend on a name.
      else if (!list.photos[key] && (found[0].name !== semester || order(semester) >= order(current))) say(`: "${found[0].name}" is not on the list`);
    }
    for (const [key, folder] of Object.entries(list.photos)) {
      if (!key.startsWith(`${area}/`)) continue;
      const n = await place(photos, folder, id, `Photos: ${key}`);
      if (n && semesterMeant(n.name) !== key.slice(area.length + 1)) wrong.push(`Photos: the folder listed as ${key} is called "${n.name}"`);
    }
  }
  for (const key of Object.keys(list.photos)) if (!AREAS.includes(key.split("/")[0])) wrong.push(`Photos: ${key} is no place of the app's`);

  // Everybody who may open the workspaces may open the photos, or no album is linked.
  if (wider(await workspaces.readers(workspaces.root), await photos.readers(photos.root))) wrong.push("Somebody who may open the workspace drive may not open the photo drive");
  return { wrong, notes };
}
