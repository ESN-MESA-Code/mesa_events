-- ============================================================
-- MESA Events Platform – nightly backups to Google Drive in readable
-- form (round 2026-12-19).
--
-- Every night the job 'backup.export' (lib/backup) writes a dated folder
-- to the backup Drive folder (BACKUP_DRIVE_FOLDER_ID): the whole database
-- as JSON (for a restore), every table as CSV, and readable Google Sheets
-- and a Google Doc (events, attendance, reimbursements, cash boxes,
-- budgets, room bookings, duties; the descriptions). A "Current" folder
-- always holds the latest readable files under the same names, so the
-- organisation can keep working from Drive if the app is ever gone.
-- backup_runs is the log Admin shows.
-- ============================================================

create table public.backup_runs (
  id           bigint generated always as identity primary key,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  status       text not null default 'running' constraint backup_runs_status_check check (status in ('running', 'done', 'failed')),
  -- Where it went: "drive", "local" or both.
  targets      text[] not null default '{}',
  folder_url   text,
  tables       integer not null default 0,
  rows_total   integer not null default 0,
  files        integer not null default 0,
  error        text
);
create index backup_runs_started_idx on public.backup_runs(started_at desc);

alter table public.backup_runs enable row level security;
create policy "Admins and the Board read backup runs" on public.backup_runs for select to authenticated
  using (public.has_role('admin') or public.has_role('board'));
revoke all on public.backup_runs from anon;
-- Written by the job (service role) only.

-- The tables a backup holds: every table of the public schema except the
-- fakes of external services and the job queue, and – data minimisation –
-- bank details and personal access tokens (members enter them again; a
-- backup on Drive should not carry IBANs or credentials).
create or replace function public.backup_tables()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select c.relname::text
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
    and c.relname not like 'fake\_%'
    and c.relname not in ('jobs', 'backup_runs', 'payout_details', 'profile_payout_details', 'esn_access_tokens', 'calendar_feeds')
  order by c.relname;
$$;
revoke all on function public.backup_tables() from public, anon, authenticated;
grant execute on function public.backup_tables() to service_role;

-- One table as a JSON array (rows as they are). Service role only.
create or replace function public.backup_table(name text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  out jsonb;
begin
  if name not in (select public.backup_tables()) then
    raise exception 'Not a backed-up table: %', name using errcode = '22023';
  end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', name) into out;
  return out;
end;
$$;
revoke all on function public.backup_table(text) from public, anon, authenticated;
grant execute on function public.backup_table(text) to service_role;

-- The sign-in accounts the profiles belong to (id and email only): a
-- restore needs them, or nobody's profile would match their login.
create or replace function public.backup_auth_users()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at)), '[]'::jsonb)
  from auth.users u;
$$;
revoke all on function public.backup_auth_users() from public, anon, authenticated;
grant execute on function public.backup_auth_users() to service_role;

-- Every night at 02:30 (Berlin time is the server's concern: UTC here).
select cron.schedule(
  'backup-export',
  '30 1 * * *',
  $$select private.enqueue_job('backup.export', '{}', 'backup.export:' || to_char(now(), 'YYYY-MM-DD'), null, true)$$
);
