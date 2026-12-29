// A local database of its own, for one run: its own containers and ports, the
// migrations of this checkout, no seed – so nothing in it says where a job
// runner is, and no worker ever comes by – and gone afterwards. Used by
// `npm run proof:drive` and `npm run test:migration`. Needs Docker.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "supabase");
// The CLI version of `npm run supabase:start`.
const CLI = /supabase@[\d.]+/.exec(readFileSync(join(root, "package.json"), "utf8"))[0];

/**
 * @param name part of the containers' names
 * @param ports the first two digits of its ports (54 is the usual local stack); below 32, because the system hands out
 *   higher ones to any connection, and then the database does not start
 * @param before only the migrations before this one
 * @param api with the REST interface (the app's client), not only Postgres
 */
export function throwawayDatabase({ name, ports, before = "~", api = false }) {
  const project = `mesa-${name}-${process.pid}`;
  const dir = mkdtempSync(join(tmpdir(), `mesa-${name}-`));
  mkdirSync(join(dir, "supabase/migrations"), { recursive: true });
  const config = readFileSync(join(source, "config.toml"), "utf8")
    .replace(/^project_id = .*$/m, `project_id = "${project}"`)
    .replace(/^((?:shadow_)?port = )54(\d{3})$/gm, `$1${ports}$2`)
    .replace(/(\[db\.seed\][^[]*?enabled = )true/, "$1false");
  writeFileSync(join(dir, "supabase/config.toml"), config);
  for (const f of readdirSync(join(source, "migrations"))) if (f < before) cpSync(join(source, "migrations", f), join(dir, "supabase/migrations", f));
  const cli = (...args) => {
    const r = spawnSync("npx", ["-y", CLI, ...args, "--workdir", dir], { encoding: "utf8" });
    return { ok: r.status === 0, text: `${r.stdout}${r.stderr}` };
  };
  return {
    dir,
    cli,
    container: `supabase_db_${project}`,
    url: `http://127.0.0.1:${ports}421`,
    start() {
      const r = api ? cli("start", "-x", "studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta,realtime,storage-api,gotrue") : cli("db", "start");
      if (!r.ok) throw new Error(`The throw-away database did not start: ${r.text.slice(-1500)}`);
    },
    /** Throws when anything of it is left. */
    remove() {
      cli("stop", "--no-backup");
      const left = ["ps -a --format {{.Names}}", "volume ls --format {{.Name}}"].flatMap((c) => {
        const r = spawnSync("docker", c.split(" "), { encoding: "utf8" });
        if (r.status !== 0) throw new Error("Docker does not say whether the throw-away database is gone");
        return r.stdout.split("\n").filter((n) => n.endsWith(project));
      });
      if (left.length) throw new Error(`Left of the throw-away database: ${left.join(", ")}`);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
