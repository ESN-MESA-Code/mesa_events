-- ============================================================
-- The public website behind a password (2026-12-21).
--
-- Until the website goes public, every page of it asks for a shared
-- password first (proxy.ts, lib/siteAccess.ts). IT sets the password and
-- switches the protection off on Admin → Public website; the switch is the
-- flag that makes the site public later.
--
-- One row. Only the password's scrypt hash is stored; a browser that knows
-- the password gets a cookie signed with a server secret over that hash, so
-- a new password signs every browser out. The proxy reads the row with the
-- service role; admins read and change it (RLS). The row starts locked and
-- without a password: nobody sees the site until IT sets one.
-- ============================================================

create table public.site_access (
  id            boolean primary key default true constraint site_access_one_row check (id),
  enabled       boolean not null default true,
  -- "scrypt$<N>$<r>$<p>$<salt>$<hash>" (lib/siteAccess.ts); null: no password yet.
  password_hash text constraint site_access_hash_format check (password_hash is null or password_hash ~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'),
  updated_at    timestamptz not null default now(),
  updated_by    text
);

insert into public.site_access (id, enabled, password_hash) values (true, true, null) on conflict (id) do nothing;

alter table public.site_access enable row level security;
revoke all on public.site_access from anon;
create policy "Admins read the website access" on public.site_access for select to authenticated
  using (public.has_role('admin'));
create policy "Admins change the website access" on public.site_access for update to authenticated
  using (public.has_role('admin'))
  with check (public.has_role('admin'));
-- No insert or delete: the one row stays.

create trigger site_access_updated_at before update on public.site_access
  for each row execute function public.set_updated_at();

-- Backups (20261219000800_backups.sql) leave the password hash out, like
-- other credentials: a restored database keeps the website locked until IT
-- sets a password again.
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
    and c.relname not in ('jobs', 'backup_runs', 'payout_details', 'profile_payout_details', 'esn_access_tokens', 'calendar_feeds', 'site_access')
  order by c.relname;
$$;
revoke all on function public.backup_tables() from public, anon, authenticated;
grant execute on function public.backup_tables() to service_role;
