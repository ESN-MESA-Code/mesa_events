// `node scripts/backup-restore.mjs database.json > restore.sql` – turns a
// backup's database.json (lib/backup/run.ts) into SQL that loads it into a
// database with the app's migrations applied, e.g. a fresh Supabase project:
//   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f restore.sql
// Every id stays as it was. Triggers and foreign-key checks are off while
// loading (session_replication_role = replica); identity counters are set
// past the highest id afterwards. Each table in the backup is emptied first,
// so it ends up exactly as backed up – also the rows the migrations put in
// (settings, reimbursement rules, channels).
// The sign-in accounts come back with id and email only: members sign in
// with Google again and land on their old profile.
// Plain Node, no dependencies – it must work when nothing else does.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/backup-restore.mjs database.json > restore.sql");
  process.exit(1);
}
const raw = readFileSync(file, "utf8");
const backup = JSON.parse(raw);
if (backup.format !== "mesa-events-backup/1" || typeof backup.tables !== "object") {
  console.error("This is not a MESA Events Platform backup (database.json).");
  process.exit(1);
}

// A dollar-quote tag that the data cannot contain.
let tag;
do tag = `mesa_${randomBytes(6).toString("hex")}`;
while (raw.includes(tag));
const lit = (value) => `$${tag}$${JSON.stringify(value)}$${tag}$::jsonb`;
const ident = (name) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Odd table name: ${name}`);
  return name;
};

const out = [];
out.push(`-- Restore of a MESA Events Platform backup made ${backup.created_at}`);
out.push("begin;");
out.push("set local session_replication_role = replica;");
out.push(`insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, u.created_at, u.created_at
from jsonb_to_recordset(${lit(backup.auth_users ?? [])}) as u(id uuid, email text, created_at timestamptz)
on conflict (id) do nothing;`);
for (const [table, rows] of Object.entries(backup.tables)) {
  if (!Array.isArray(rows)) continue;
  const t = ident(table);
  // Only the columns that take values (no generated ones); a table this database does not have is skipped.
  out.push(`do $restore$
declare cols text;
begin
  if to_regclass('public.${t}') is null then
    raise notice 'skipped ${t}: not in this database';
    return;
  end if;
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns where table_schema = 'public' and table_name = '${t}' and is_generated = 'NEVER';
  delete from public.${t};
  execute format('insert into public.${t} (%s) overriding system value select %s from jsonb_populate_recordset(null::public.${t}, $1) on conflict do nothing', cols, cols)
  using ${lit(rows)};
end;
$restore$;`);
}
out.push(`-- Identity counters past the highest id.
do $restore$
declare r record;
begin
  for r in select c.table_name, c.column_name from information_schema.columns c where c.table_schema = 'public' and c.is_identity = 'YES' loop
    execute format('select setval(pg_get_serial_sequence(%L, %L), greatest(coalesce((select max(%I) from public.%I), 0), 1))', 'public.' || r.table_name, r.column_name, r.column_name, r.table_name);
  end loop;
end;
$restore$;`);
out.push("commit;");
process.stdout.write(out.join("\n\n") + "\n");
