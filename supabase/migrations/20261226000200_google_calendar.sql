-- ============================================================
-- Google Calendar sync (2026-12-26): every member gets a calendar "MESA
-- Events" in their own Google Calendar, kept up to date by jobs. Replaces the
-- personal iCal link once GOOGLE_CALENDAR_SYNC=on (docs/DEPLOY.md).
--
-- 1. private.member_calendar_items(): what a member sees in their calendar –
--    one definition for the iCal link and the Google calendar.
-- 2. google_calendars (one per member) and google_calendar_entries (what was
--    written there, to send only changes).
-- 3. A change of an event, a roster or an internal event queues
--    'calendar.sync_item'; 'calendar.sync_member' brings one member's whole
--    calendar up to date; 'calendar.enrol' finds members without one.
-- ============================================================

-- ── 1. A member's calendar ──────────────────────────────────────────────────

create or replace function private.member_calendar_items(member uuid, since timestamptz)
returns table (uid text, kind text, part text, title text, starts_at timestamptz, ends_at timestamptz, location text, description text, path text, cancelled boolean, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  board boolean;
begin
  select coalesce(bool_or(r.role in ('executive', 'hr', 'board')), false) into board
  from public.role_members r join public.profiles p on p.email = r.email
  where p.id = member;

  return query
  select 'event-' || e.id::text || '@mesa',
         case when e.audience = 'members' then 'members_event' else 'event' end,
         a.role,
         e.title,
         e.starts_at,
         e.ends_at,
         concat_ws(', ', nullif(e.location, ''), nullif(e.address_street, ''), nullif(concat_ws(' ', nullif(e.address_postal_code, ''), nullif(e.address_city, '')), '')),
         concat_ws(E'\n',
           case when nullif(trim(coalesce(e.meeting_point, '')), '') is not null or e.meeting_street is not null then
             'Meeting point: '
             || concat_ws(', ', nullif(trim(coalesce(e.meeting_point, '')), ''), nullif(e.meeting_street, ''), nullif(concat_ws(' ', nullif(e.meeting_postal_code, ''), nullif(e.meeting_city, '')), ''))
             || coalesce(' at ' || to_char(e.meeting_time, 'HH24:MI'), '')
           end,
           case a.role when 'oc' then 'You are the OC.' when 'helper' then 'You are a helper.' end,
           case when e.status = 'understaffed' then 'Short of helpers.' end),
         '/events/' || e.id::text,
         e.status = 'cancelled',
         e.updated_at
  from public.events e
  left join public.assignments a on a.event_id = e.id and a.profile_id = member and a.status = 'active'
  where e.source = 'platform'
    and e.status in ('scheduled', 'understaffed', 'confirmed', 'cancelled', 'completed')
    and e.starts_at > since
  union all
  select 'internal-' || i.id::text || '@mesa',
         i.kind::text,
         p.role,
         i.title,
         i.starts_at,
         i.ends_at,
         nullif(i.location, ''),
         concat_ws(E'\n',
           case p.role when 'oc' then 'You are the OC.' when 'helper' then 'You are a helper.' when 'attendee' then 'You signed up.' end,
           nullif(i.note, ''),
           case when i.kind = 'office_hour' then nullif(s.description, '') end,
           case when i.presentation_url is not null then 'Presentation: ' || i.presentation_url end),
         case when i.kind = 'office_hour' then '/office-hours/' else '/internal/' end || i.id::text,
         i.status = 'cancelled',
         i.updated_at
  from public.internal_events i
  join public.internal_kind_settings s on s.kind = i.kind
  left join public.internal_event_people p on p.internal_event_id = i.id and p.profile_id = member
  where (i.kind <> 'board_meeting' or board)
    and i.starts_at > since;
end;
$$;
revoke all on function private.member_calendar_items(uuid, timestamptz) from public, anon, authenticated;

-- The iCal link answers as before.
create or replace function public.calendar_feed_items(token text)
returns table (uid text, kind text, title text, starts_at timestamptz, ends_at timestamptz, location text, description text, path text, cancelled boolean, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  owner_email text;
begin
  select f.profile_id, p.email into owner, owner_email
  from public.calendar_feeds f join public.profiles p on p.id = f.profile_id
  where f.token_hash = encode(extensions.digest(coalesce(token, ''), 'sha256'), 'hex');
  if owner is null
     or owner_email not like '%@' || public.workspace_domain()
     or not exists (select 1 from public.organiser_acknowledgements a where a.email = owner_email and a.version = public.confidentiality_version()) then
    raise exception 'Unknown calendar feed' using errcode = 'P0002';
  end if;
  -- Calendar apps poll often; note the use at most hourly.
  update public.calendar_feeds set last_used_at = now()
  where profile_id = owner and (last_used_at is null or last_used_at < now() - interval '1 hour');

  return query
  select i.uid, case i.kind when 'members_event' then 'event' else i.kind end, i.title, i.starts_at, i.ends_at, i.location, i.description, i.path, i.cancelled, i.updated_at
  from private.member_calendar_items(owner, now() - interval '183 days') i;
end;
$$;

-- ── 2. The Google calendars ─────────────────────────────────────────────────

create table public.google_calendars (
  profile_id  uuid primary key references public.profiles(id) on delete cascade,
  -- Off: the member does not want it (or deleted the calendar in Google).
  enabled     boolean not null default true,
  calendar_id text,
  synced_at   timestamptz,
  last_error  text constraint google_calendars_error_check check (length(last_error) <= 500),
  created_at  timestamptz not null default now()
);
alter table public.google_calendars enable row level security;
revoke all on public.google_calendars from anon, authenticated;
grant select on public.google_calendars to authenticated;
grant all on public.google_calendars to service_role;
create policy "Members read their own Google calendar" on public.google_calendars
  for select to authenticated using (public.is_workspace_member() and profile_id = auth.uid());

create table public.google_calendar_entries (
  profile_id   uuid not null references public.google_calendars(profile_id) on delete cascade,
  uid          text not null,
  content_hash text not null,
  starts_at    timestamptz not null,
  primary key (profile_id, uid)
);
create index google_calendar_entries_uid_idx on public.google_calendar_entries (uid);
alter table public.google_calendar_entries enable row level security;
revoke all on public.google_calendar_entries from anon, authenticated;
grant all on public.google_calendar_entries to service_role;

/**
 * What belongs in the calendars: one member's whole calendar (member), or one
 * item in everybody's (item). One row per calendar and item; uid is null for a
 * calendar where nothing belongs. No row at all: the member has no access (left,
 * or did not accept the current rules) – their calendar is left alone.
 */
create or replace function public.google_calendar_items(member uuid default null, item text default null)
returns table (profile_id uuid, email text, calendar_id text, uid text, kind text, part text, title text, starts_at timestamptz, ends_at timestamptz, location text, description text, path text, cancelled boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select g.profile_id, p.email, g.calendar_id, i.uid, i.kind, i.part, i.title, i.starts_at, i.ends_at, i.location, i.description, i.path, i.cancelled
  from public.google_calendars g
  join public.profiles p on p.id = g.profile_id
  left join lateral private.member_calendar_items(g.profile_id, now() - interval '30 days') i on item is null or i.uid = item
  where g.enabled
    and (member is not null or item is not null)
    and (member is null or g.profile_id = member)
    and (member is not null or g.calendar_id is not null)
    and p.email like '%@' || public.workspace_domain()
    and exists (select 1 from public.organiser_acknowledgements a where a.email = p.email and a.version = public.confidentiality_version());
$$;
revoke all on function public.google_calendar_items(uuid, text) from public, anon, authenticated;
grant execute on function public.google_calendar_items(uuid, text) to service_role;

-- ── 3. Jobs ─────────────────────────────────────────────────────────────────

create or replace function public.enqueue_google_calendar(member uuid, wait_seconds integer default 0)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.enqueue_job('calendar.sync_member', jsonb_build_object('profile_id', member), 'calendar.sync_member:' || member, null, true, make_interval(secs => wait_seconds));
$$;
revoke all on function public.enqueue_google_calendar(uuid, integer) from public, anon, authenticated;
grant execute on function public.enqueue_google_calendar(uuid, integer) to service_role;

/**
 * Gives every member with access a calendar and queues those not set up yet –
 * all of them with everyone (nightly: roles and rules may have changed). Spread
 * out, so the other jobs are not held up.
 */
create or replace function public.enrol_google_calendars(everyone boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer := 0;
  m uuid;
begin
  insert into public.google_calendars (profile_id)
  select p.id from public.profiles p
  where p.email like '%@' || public.workspace_domain()
    and exists (select 1 from public.organiser_acknowledgements a where a.email = p.email and a.version = public.confidentiality_version())
  on conflict (profile_id) do nothing;
  for m in
    select g.profile_id from public.google_calendars g
    where g.enabled and (everyone or g.calendar_id is null) order by g.created_at, g.profile_id
  loop
    perform public.enqueue_google_calendar(m, n * 5);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.enrol_google_calendars(boolean) from public, anon, authenticated;
grant execute on function public.enrol_google_calendars(boolean) to service_role;

/** The member's own switch: off removes the calendar from their Google account. */
create or replace function public.set_my_google_calendar(turn_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  insert into public.google_calendars (profile_id, enabled) values (auth.uid(), coalesce(turn_on, true))
  on conflict (profile_id) do update set enabled = excluded.enabled, last_error = null;
  perform public.enqueue_google_calendar(auth.uid());
end;
$$;
revoke all on function public.set_my_google_calendar(boolean) from public, anon;
grant execute on function public.set_my_google_calendar(boolean) to authenticated;

-- One change, one job; several within a minute (a roster being adjusted) count as one.
create or replace function private.sync_calendar_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  row_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  item text := tg_argv[0] || '-' || (coalesce(row_new, row_old) ->> tg_argv[1]) || '@mesa';
begin
  -- Nobody has a calendar while the sync is not switched on.
  if exists (select 1 from public.google_calendars where calendar_id is not null) then
    perform private.enqueue_job('calendar.sync_item', jsonb_build_object('uid', item), 'calendar.sync_item:' || item, null, true, interval '1 minute');
  end if;
  return null;
end;
$$;
revoke all on function private.sync_calendar_item() from public, anon, authenticated;

create trigger sync_calendar_on_event
  after insert or delete or update of title, starts_at, ends_at, status, location, address_street, address_postal_code, address_city,
    meeting_point, meeting_street, meeting_postal_code, meeting_city, meeting_time, audience on public.events
  for each row execute function private.sync_calendar_item('event', 'id');
create trigger sync_calendar_on_roster after insert or delete or update of profile_id, role, status on public.assignments
  for each row execute function private.sync_calendar_item('event', 'event_id');
create trigger sync_calendar_on_internal after insert or delete or update on public.internal_events
  for each row execute function private.sync_calendar_item('internal', 'id');
create trigger sync_calendar_on_internal_people after insert or delete or update on public.internal_event_people
  for each row execute function private.sync_calendar_item('internal', 'internal_event_id');

-- New members within the hour; everybody nightly, after the roles were read (04:00).
-- With the sync off the job does nothing.
select cron.schedule('enrol-google-calendars', '10 * * * *', $$select private.enqueue_job('calendar.enrol', '{}', 'calendar.enrol', null, true)$$);
select cron.schedule('refresh-google-calendars', '30 4 * * *', $$select private.enqueue_job('calendar.enrol', '{"everyone": true}', 'calendar.enrol:everyone', null, true)$$);

-- ── The fake Google Calendar (tests, local) ─────────────────────────────────

create table public.fake_calendars (
  id         text primary key,
  email      text not null,
  summary    text not null,
  labels     jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create table public.fake_calendar_events (
  calendar_id text not null references public.fake_calendars(id) on delete cascade,
  id          text not null,
  body        jsonb not null,
  writes      integer not null default 1,
  primary key (calendar_id, id)
);
alter table public.fake_calendars enable row level security;
alter table public.fake_calendar_events enable row level security;
revoke all on public.fake_calendars, public.fake_calendar_events from anon, authenticated;
grant all on public.fake_calendars, public.fake_calendar_events to service_role;

-- ── Staging: the reset knows the new tables ─────────────────────────────────
do $$
declare
  def text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
begin
  if position('''calendar_feeds'',' in def) = 0 then
    raise exception 'staging_wipe_lists() looks different than expected';
  end if;
  execute replace(def, '''calendar_feeds'',', '''calendar_feeds'', ''google_calendars'', ''google_calendar_entries'', ''fake_calendars'', ''fake_calendar_events'',');
end;
$$;
