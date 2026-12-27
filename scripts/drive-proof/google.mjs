// The few calls of the proof that the app itself never makes. Errors say what
// was tried, the status and Google's reason in one word – never its text, and
// never an address. An answer that is not what was asked for is an error, never
// "nothing there".
const API = "https://www.googleapis.com/drive/v3";
const FOLDER = "application/vnd.google-apps.folder";
const ALL = "supportsAllDrives=true";
const text = (v) => typeof v === "string" && v !== "";

export function proofGoogle(token, fetchFn = fetch, pause = (ms) => new Promise((r) => setTimeout(r, ms))) {
  /** Null: Drive says there is no such thing (404). Told to wait, a question is asked again; anything that changes Drive is not. */
  async function call(what, method, path, body, tries = 4) {
    let res;
    let json;
    try {
      res = await fetchFn(`${API}/${path}`, { method, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
      const said = res.status === 204 ? "{}" : await res.text();
      try {
        json = JSON.parse(said);
      } catch {
        json = null;
      }
    } catch {
      throw new Error(`${what}: no answer`);
    }
    if (res.status === 404) return null;
    if (method === "GET" && tries > 1 && (res.status === 429 || (res.status === 403 && /^(user)?rateLimitExceeded$/i.test(json?.error?.errors?.[0]?.reason ?? "")))) {
      await pause((5 - tries) * 15_000);
      return call(what, method, path, body, tries - 1);
    }
    if (!res.ok) throw new Error(`${what} failed (${res.status}${/^[A-Za-z]{1,60}$/.test(json?.error?.errors?.[0]?.reason ?? "") ? `, ${json.error.errors[0].reason}` : ""})`);
    // Taking access away answers with nothing.
    if (method !== "DELETE" && (!json || typeof json !== "object" || Array.isArray(json))) throw new Error(`${what}: the answer cannot be read`);
    return json;
  }
  /** Every page, every entry as it should be, or an error. */
  const pages = async (what, path, key, fine) => {
    const out = [];
    const seen = new Set();
    for (let next = ""; ; ) {
      const page = await call(what, "GET", `${path}${next}`);
      if (!page) throw new Error(`${what}: Drive says it is not there`);
      if (key === "files" && page.incompleteSearch !== false) throw new Error(`${what}: Drive did not look everywhere`);
      const more = page.nextPageToken;
      if (!Array.isArray(page[key]) || !page[key].every((x) => x && text(x.id) && fine(x)) || (more !== undefined && (!text(more) || seen.has(more)))) throw new Error(`${what}: the answer cannot be read`);
      out.push(...page[key]);
      if (more === undefined) return out;
      seen.add(more);
      next = `&pageToken=${encodeURIComponent(more)}`;
    }
  };
  const e = encodeURIComponent;
  /** In the folder (null: the whole drive), the bin asked for on its own: without `trashed` it is not said what a listing covers. */
  const files = async (drive, folder) => {
    const out = [];
    for (const trashed of [false, true]) {
      const q = `${folder ? `'${folder}' in parents and ` : ""}trashed = ${trashed}`;
      out.push(...(await pages("Listing a test drive", `files?corpora=drive&driveId=${e(drive)}&includeItemsFromAllDrives=true&${ALL}&pageSize=1000&fields=nextPageToken,incompleteSearch,files(id,trashed,mimeType)&q=${e(q)}`, "files", (f) => f.trashed === trashed && text(f.mimeType))));
    }
    return out.map((f) => ({ id: f.id, folder: f.mimeType === FOLDER }));
  };
  const node = async (id) => {
    const f = await call("Reading where a folder is", "GET", `files/${e(id)}?${ALL}&fields=id,mimeType,driveId,parents,trashed,appProperties`);
    if (!f) return null;
    if (f.id !== id || !text(f.mimeType) || typeof f.trashed !== "boolean" || (f.parents !== undefined && !Array.isArray(f.parents))) throw new Error("Reading where a folder is: the answer cannot be read");
    return { id, driveId: f.driveId ?? null, parent: f.parents?.length === 1 ? f.parents[0] : null, folder: f.mimeType === FOLDER, trashed: f.trashed, run: f.appProperties?.mesaKind === "container" ? (f.appProperties.mesaEventId ?? null) : null };
  };
  return {
    node,
    /** The shared drive an id is in; for the real drives this is the only thing ever asked. */
    driveOf: async (id) => (await call("Reading which drive a folder is in", "GET", `files/${e(id)}?${ALL}&fields=id,driveId`))?.driveId ?? null,
    name: async (id) => (await call("Reading a test drive's name", "GET", `drives/${e(id)}?fields=id,name`))?.name ?? null,
    /** How many things are in the folder (null: in the whole drive), the bin included. */
    contents: async (drive, folder) => (await files(drive, folder)).length,
    /** Everything at any depth, the bin included. */
    tree: async (drive, folder) => {
      const out = [];
      for (const todo = [folder]; todo.length; ) {
        const inner = await files(drive, todo.pop());
        out.push(...inner);
        todo.push(...inner.filter((f) => f.folder).map((f) => f.id));
      }
      return out;
    },
    /** Who may open a folder or a drive. `who`: a person's address, or the kind of anything else. */
    permissions: async (id) =>
      (await pages("Reading who may open a folder", `files/${e(id)}/permissions?${ALL}&pageSize=100&fields=nextPageToken,permissions(id,type,role,emailAddress,permissionDetails(inherited))`, "permissions", (p) => text(p.type) && text(p.role) && (p.type !== "user" || text(p.emailAddress)))).map((p) => ({
        id: p.id,
        role: p.role,
        who: p.type === "user" ? p.emailAddress.toLowerCase() : p.type,
        direct: !p.permissionDetails?.length || p.permissionDetails.some((d) => !d.inherited),
      })),
    share: async (folder, guest) => {
      const p = await call("Sharing a folder", "POST", `files/${e(folder)}/permissions?${ALL}&sendNotificationEmail=false&fields=id`, { type: "user", role: "reader", emailAddress: guest });
      if (!text(p?.id)) throw new Error(p ? "Sharing a folder: the answer cannot be read" : "Sharing a folder: the folder is not there");
      return p.id;
    },
    /** Whether it is gone is looked up afterwards, whatever this says. */
    unshare: async (folder, permission) => void (await call("Taking access away", "DELETE", `files/${e(folder)}/permissions/${e(permission)}?${ALL}`)),
    /** For a folder that is known to be there: "not found" is an error too. */
    trash: async (folder) => {
      const done = await call("Putting a folder in the bin", "PATCH", `files/${e(folder)}?${ALL}&fields=id,trashed`, { trashed: true });
      if (!done) throw new Error("Putting a folder in the bin: Drive says it is not there");
      if (done.id !== folder || done.trashed !== true) throw new Error("Putting a folder in the bin: Drive does not show it there");
    },
  };
}
