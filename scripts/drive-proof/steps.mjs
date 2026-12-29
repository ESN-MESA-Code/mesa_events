// What the app takes for granted about Drive (lib/jobs/driveFolders.ts, lib/jobs/workspace.ts), step by step
// against one drive, and the real jobs against it. scripts/drive-proof.mjs runs it on empty test drives;
// tests/unit/driveProof.test.ts and tests/db/driveProof.test.ts on the fake one, so the steps are known to work.
const FOLDER = "application/vnd.google-apps.folder";

const must = (yes, what) => {
  if (!yes) throw new Error(what);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Listings and permissions lag behind: asked again for up to a minute. */
const patient = (t) => async (what, ask) => {
  for (let i = 0; i < 12; i++) {
    if (i) await t.wait(5000);
    if (await ask()) return i * 5;
  }
  throw new Error(`${what} – not within a minute`);
};

/**
 * @param drive the app's client (lib/google/types.ts DriveClient)
 * @param t { wider, step(text) (awaited), wait(ms), loseNextAnswer(), share(folderId), watch(folderId, inner, made), unshare(folderId), elsewhere: a folder in the other drive }
 *   Nothing goes to the bin here: whoever runs this first makes sure that the guest is out (./run.mjs).
 */
export async function proveDrive(drive, t) {
  const listed = patient(t);

  const everybody = await drive.readers(drive.root);
  must(everybody.length, "the drive does not say who may open it");
  await t.step(`who may open the drive can be read (${everybody.length} entries)`);

  const box = { id: await drive.newFolderId(), name: `App proof ${new Date().toISOString().slice(0, 16)}`, parentId: drive.root, stamp: { eventId: null, kind: "container" } };
  await drive.createFolder(box);
  const semester = async (name) => (await drive.createFolder({ id: await drive.newFolderId(), name, parentId: box.id, stamp: box.stamp })).id;
  const [winter, summer] = [await semester("2026 WiSe"), await semester("2027 SoSe")];
  await t.step("folders are made with reserved ids in this shared drive");

  const stamp = { eventId: crypto.randomUUID(), kind: "workspace" };
  const wanted = { id: await drive.newFolderId(), name: "2027-03-30 Proof", parentId: winter, stamp };
  t.loseNextAnswer();
  await drive.createFolder(wanted).then(
    () => must(false, "the answer should have been lost"),
    (e) => must(/lost/.test(String(e?.message)), String(e?.message ?? e))
  );
  const event = await drive.createFolder(wanted);
  must(event.id === wanted.id && event.mimeType === FOLDER && event.parentId === winter && !event.trashed && same(event.stamp, stamp), `the folder found after a lost answer is not the one asked for: ${JSON.stringify(event)}`);
  await listed("the folder in its semester", async () => (await drive.foldersNamed(winter, wanted.name)).length > 0);
  must((await drive.foldersNamed(winter, wanted.name)).length === 1, "the retry made a second folder");
  await t.step("a lost answer: the retry gets the same folder (id, type, stamp, place), and there is one");

  const info = { ...stamp, kind: "info" };
  const doc = await drive.createDoc(event.id, "Event info", "<p>First.</p>", info);
  await drive.replaceDoc(doc.id, "<p>Second.</p>", info);
  await drive.replaceDoc(doc.id, "<p>Third.</p>", info);
  must(!(await drive.getNode(doc.id))?.locked, "the Doc is read-only: Drive would refuse the next update");
  must(same((await drive.getNode(doc.id))?.stamp, info), "the Doc lost its stamp");
  const link = await drive.createShortcut(event.id, "Photos", t.elsewhere, { ...stamp, kind: "photos_link" });
  must((await drive.getNode(link.id))?.targetId === t.elsewhere, "the shortcut does not lead to its folder");
  const late = await listed("Doc and folder by their stamps", async () => (await drive.findStamped(info, event.id)).length === 1 && (await drive.findStamped(stamp)).length === 1);
  await t.step(`a Doc is written and written over twice; it and the folder are found by their stamps (after about ${late} s)`);

  const contents = async () => (await drive.listFiles(event.id)).map((f) => f.id).sort();
  await listed("the folder's files", async () => (await contents()).length === 2);
  const before = await contents();
  const [here, there] = [await drive.readers(winter), await drive.readers(summer)];
  must(here.length && same(here, there), "two plain folders of one drive do not have the same readers");
  must(!t.wider(await drive.readers(doc.id), everybody), "a Doc's readers are not the drive's");
  await drive.patchNode(event.id, { name: "2027-04-02 Proof", move: { from: winter, to: summer } });
  const moved = await drive.getNode(event.id);
  must(moved?.id === event.id && moved.parentId === summer && moved.name === "2027-04-02 Proof" && same(moved.stamp, stamp), "the folder was not moved and renamed as one");
  must((await drive.getNode(doc.id))?.parentId === event.id, "the Doc did not come along");
  await listed("the same files after the move", async () => same(await contents(), before));
  await t.step("the folder moves to another semester: same id, so same link, and the same files in it");

  // A folder of its own for the guest: nothing was ever in it.
  const forGuest = await semester("2028 SoSe");
  await t.share(forGuest);
  await listed("the guest among the readers", async () => t.wider(await drive.readers(forGuest), everybody));
  must(!t.wider(await drive.readers(summer), everybody), "sharing one folder changed the other");
  const inherits = { id: await drive.newFolderId(), name: "inside", parentId: forGuest, stamp: box.stamp };
  t.watch(forGuest, inherits.id);
  await drive.createFolder(inherits);
  t.watch(forGuest, inherits.id, true);
  await listed("the guest among the readers of a folder inside", async () => t.wider(await drive.readers(inherits.id), everybody));
  await t.unshare(forGuest);
  must(!t.wider(await drive.readers(forGuest), everybody) && !t.wider(await drive.readers(inherits.id), everybody), "the guest is still among the readers");
  await t.step("a folder shared with a guest is recognised, also from inside it, and so is the end of that: the app would not move or write there");
}

/**
 * The app's own jobs, with a local database: they make an event's folders and Docs, copy material, and refuse
 * where they should.
 * @param admin the local database (service role)
 * @param ws, photos the two clients the jobs use
 * @param run (kind, eventId, more) => the job's result
 * @param t { photos, ws }: as in proveDrive(), one for each drive
 */
export async function proveJobs({ admin, ws, photos, run }, t) {
  const listed = patient(t.ws);
  const { step } = t.ws;
  const ok = (r) => {
    must(!r.error, `database: ${r.error?.message}`);
    return r.data;
  };
  const made = [];
  let series;
  const event = async (title, starts_at) => {
    const e = ok(await admin.from("events").insert({ title, starts_at, status: "confirmed", location: "Proof" }).select("id").single());
    made.push(e.id);
    return e.id;
  };
  const row = async (id) => ok(await admin.from("event_workspaces").select("*").eq("event_id", id).single());
  try {
    const [one, two] = [await event("Proof one", "2027-06-10T18:00:00Z"), await event("Proof two", "2027-06-17T18:00:00Z")];
    // The areas and categories are set up by hand: the job makes none, and takes none by its name.
    const area = await photos.createFolder({ id: await photos.newFolderId(), name: "Public Events", parentId: photos.root, stamp: { eventId: null, kind: "container" } });
    ok(await admin.from("drive_containers").insert({ root_id: photos.root, path: "Public Events", folder_id: area.id }));
    const category = await ws.createFolder({ id: await ws.newFolderId(), name: "Local Events", parentId: ws.root, stamp: { eventId: null, kind: "container" } });
    ok(await admin.from("drive_containers").insert({ root_id: ws.root, path: "Local Events", folder_id: category.id }));
    series = ok(await admin.from("drive_series").insert({ category: "Local Events", name: `Proof ${one}` }).select("id").single()).id;
    ok(await admin.from("event_workspaces").upsert([one, two].map((event_id) => ({ event_id, series_id: series })), { onConflict: "event_id" }));
    await run("drive.workspace_sync", one);
    await run("drive.workspace_sync", one);
    let w = await row(one);
    const album = ok(await admin.from("event_photo_folders").select("folder_id").eq("event_id", one).single()).folder_id;
    must(w.folder_id && w.info_doc_id && w.description_doc_id && !w.drive_problem && same(w.file_problems, {}), `the workspace is not as it should be: ${JSON.stringify(w)}`);
    must((await ws.getNode(w.photos_shortcut_id))?.targetId === album && (await photos.getNode(album))?.stamp?.eventId === one, "the shortcut does not lead to the event's photo folder");
    await step("the job makes folder, Docs, photo folder and the link between them, and the second run changes nothing");

    // Something of the team's. (Stamped as a copy: that is what the app does not take for its own.)
    await ws.createDoc(w.folder_id, "Packing list", "<p>Tent</p>", { eventId: one, kind: "copy", source: "proof" });
    await listed("the team's file", async () => (await ws.listFiles(w.folder_id)).some((f) => f.name === "Packing list"));
    const first = await run("drive.workspace_copy", two, { from_event_id: one });
    const again = await run("drive.workspace_copy", two, { from_event_id: one });
    must(first.copied === 1 && again.copied === 0 && again.into === first.into, `copying: ${JSON.stringify([first, again])}`);
    await step("the job copies the team's file once, also when asked twice");

    // Moving: an event of which there is only an empty photo folder. This job writes no document.
    const three = await event("Proof three", "2027-06-24T18:00:00Z");
    await run("drive.ensure_folder", three);
    const pics = async () => ok(await admin.from("event_photo_folders").select("folder_id, drive_problem").eq("event_id", three).single());
    const { folder_id: moving } = await pics();
    const home = (await photos.getNode(moving)).parentId;
    const place = ok(await admin.from("drive_containers").select("folder_id").eq("root_id", photos.root).eq("path", "Public Events").single()).folder_id;
    const winter = await photos.createFolder({ id: await photos.newFolderId(), name: "2027 WiSe", parentId: place, stamp: { eventId: null, kind: "container" } });
    await listed("the new semester", async () => (await photos.foldersNamed(place, "2027 WiSe")).length === 1);
    const album0 = await photos.readers(photos.root);
    await t.photos.share(winter.id);
    await listed("the guest among the semester's readers", async () => t.photos.wider(await photos.readers(winter.id), album0));
    ok(await admin.from("events").update({ starts_at: "2027-11-10T18:00:00Z" }).eq("id", three));
    await run("drive.ensure_folder", three);
    must((await pics()).drive_problem === "access" && (await photos.getNode(moving)).parentId === home, `the folder should have stayed where it was: ${JSON.stringify(await pics())}`);
    await t.photos.unshare(winter.id);
    await step("the job does not move a folder to where more people could open it");

    // Writing: a workspace made up for this, with nothing in it.
    const four = await event("Proof four", "2027-06-28T18:00:00Z");
    const home4 = (await ws.getNode(w.folder_id)).parentId;
    const bare = await ws.createFolder({ id: await ws.newFolderId(), name: "2027 SoSe - 2027-06-28 Proof four", parentId: home4, stamp: { eventId: four, kind: "workspace" } });
    ok(await admin.from("event_workspaces").upsert({ event_id: four, folder_id: bare.id, series_id: series, folder_path: `Local Events/Proof ${one}/2027 SoSe - 2027-06-28 Proof four`, parent_id: home4 }, { onConflict: "event_id" }));
    const everybody = await ws.readers(ws.root);
    await t.ws.share(bare.id);
    await listed("the guest among the workspace's readers", async () => t.ws.wider(await ws.readers(bare.id), everybody));
    const refused = await run("drive.workspace_sync", four);
    const after = await row(four);
    must(refused.stopped === "shared" && !after.info_doc_id && !after.description_doc_id && same(after.pending_files, {}), `the job should have refused: ${JSON.stringify(refused)}`);
    must(!(await ws.listFiles(bare.id)).length, "something was written into the shared workspace");
    await t.ws.unshare(bare.id);
    await step("the job writes nothing into a workspace a guest can open");
  } finally {
    ok(await admin.from("jobs").delete().in("event_id", made));
    ok(await admin.from("events").delete().in("id", made));
    ok(await admin.from("drive_containers").delete().in("root_id", [ws.root, photos.root]));
    if (series) ok(await admin.from("drive_series").delete().eq("id", series));
  }
}
