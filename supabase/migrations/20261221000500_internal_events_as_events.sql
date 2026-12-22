-- ============================================================
-- MESA Events Platform – internal events are events, for members only
-- (round 2026-12-21, later).
--
-- An internal event (the Christmas party for members, a team weekend, a
-- welcome evening for newbies) works like any MESA event: it comes back
-- every semester, has an OC and helpers, a description, a price Finance
-- approves, a (private) pretix page, attendance, a cash box, a hand-in and
-- a Playbook for the next run. Before, it was a row of internal_events with
-- only a note, a capacity and sign-ups – none of that.
--
-- Now it is an ordinary event with audience = 'members':
-- * planned outside the months, on the same own track as weekend trips and
--   special events ("draft" → on the calendar → team complete; a call for
--   OCs and helpers to everyone or to the people invited; its own
--   description deadline) – by HR and the Board (or the Events team);
-- * never on the public website (public_hidden is forced), not in the
--   funding counts of the attendance overview, not uploaded to ESN
--   Activities, and its slots are not claimable (the call staffs it);
-- * the pricing goes to Finance as for every event; Comms makes its pretix
--   page hidden (only reachable by its link, shared with members);
-- * "Run it again" (repeat_event) copies an event to a new date as a draft,
--   in the same series, with its pricing as a draft – the Playbook of the
--   last run shows up by itself (same format or title).
-- Stammtisch, office hours, Tuesday Talks and board meetings stay in
-- internal_events. Old rows of kind 'internal' stay readable; the planner no
-- longer makes new ones.
-- ============================================================

alter table public.events add column audience text not null default 'everyone'
  constraint events_audience_check check (audience in ('everyone', 'members'));
comment on column public.events.audience is
  '''everyone'': an ESN event (website, ESN Activities). ''members'': an internal event for MESA members only (round 2026-12-21).';
create index events_members_only_idx on public.events (starts_at) where audience = 'members';

-- Who plans an event: the Events team; for an internal event also HR and the Board.
create or replace function private.plans_event(e public.events)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('events') or (e.audience = 'members' and public.is_internal_planner());
$$;
revoke all on function private.plans_event(public.events) from public, anon, authenticated;

create or replace function private.plans_event_id(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('events')
      or (public.is_internal_planner() and exists (select 1 from public.events e where e.id = event and e.audience = 'members'));
$$;
revoke all on function private.plans_event_id(uuid) from public, anon, authenticated;

-- A members-only event is never public and never in a month's schedule.
create or replace function private.guard_members_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.audience is distinct from old.audience
     and coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and coalesce(current_setting('mesa.system_update', true), '') <> 'on'
     and not public.has_role('events') then
    raise exception 'Only the Events team changes who an event is for' using errcode = '42501';
  end if;
  if new.audience = 'members' then
    new.public_hidden := true;
    if new.cycle_id is not null then
      raise exception 'An internal event is planned outside the month''s schedule' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger events_guard_members_only before insert or update on public.events
  for each row execute function private.guard_members_only();

-- HR and the Board change their internal events as the Events team does.
create policy "HR and the Board change internal events" on public.events for update to authenticated
  using (audience = 'members' and public.is_internal_planner())
  with check (audience = 'members' and public.is_internal_planner());

-- …and staff them (the call picks through decide_big_event_answer(); this is "Add directly").
create policy "HR and the Board assign on internal events" on public.assignments for insert to authenticated
  with check (public.is_internal_planner() and exists (select 1 from public.events e where e.id = event_id and e.audience = 'members'));
create policy "HR and the Board change assignments on internal events" on public.assignments for update to authenticated
  using (public.is_internal_planner() and exists (select 1 from public.events e where e.id = event_id and e.audience = 'members'))
  with check (public.is_internal_planner() and exists (select 1 from public.events e where e.id = event_id and e.audience = 'members'));
create policy "HR and the Board remove assignments on internal events" on public.assignments for delete to authenticated
  using (public.is_internal_planner() and exists (select 1 from public.events e where e.id = event_id and e.audience = 'members'));

-- The Events team's checks, for the event's planners: function bodies with
-- the same text, the Events role swapped for "plans this event".
do $$
declare
  f record;
  def text;
  changed text;
  swaps text[][] := array[
    -- Triggers on events: the old row says whose event it is.
    array['or public.has_role(''events'') then', 'or private.plans_event(old) then'],
    -- Functions with an event uuid.
    array['if not public.has_role(''events'') then', 'if not private.plans_event_id(event) then']
  ];
  i int;
begin
  for f in
    select p.oid, n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname, p.proname) in (
      ('public', 'guard_event_update'),
      ('public', 'guard_event_sorting'),
      ('public', 'guard_event_own_deadline'),
      ('public', 'cancel_event'),
      ('public', 'reopen_event')
    )
  loop
    def := pg_get_functiondef(f.oid);
    changed := def;
    for i in 1 .. array_length(swaps, 1) loop
      changed := replace(changed, swaps[i][1], swaps[i][2]);
    end loop;
    if changed = def then
      raise exception 'Nothing to change in %', f.name;
    end if;
    execute changed;
  end loop;
end;
$$;

-- Its pricing: the OC, the Events team, the Board – and HR for an internal event.
create or replace function private.may_propose_budget(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_oc(event) or public.has_role('events') or public.has_role('board') or private.plans_event_id(event);
$$;
revoke all on function private.may_propose_budget(uuid) from public, anon, authenticated;

-- ── The own track: big events and internal events ─────────────────────────────
create or replace function private.on_own_track(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.events e where e.id = event and e.cycle_id is null and e.source = 'platform'
                 and (e.type in ('special', 'weekend_trip') or e.audience = 'members'));
$$;
revoke all on function private.on_own_track(uuid) from public, anon, authenticated;

create or replace function private.require_big_event_planner(event uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.plans_event_id(event) then
    raise exception 'Only the Events team (and HR and the Board for internal events) can do this' using errcode = '42501';
  end if;
  if not (private.is_big_event(event) or private.on_own_track(event)) then
    raise exception 'Only weekend trips, special events and internal events have a call' using errcode = '22023';
  end if;
end;
$$;
revoke all on function private.require_big_event_planner(uuid) from public, anon, authenticated;

-- Members-only events are kept off the website, the funding counts and the claimable slots.
do $$
declare
  def text;
  changed text;
begin
  def := pg_get_functiondef('private.is_site_event(public.events)'::regprocedure);
  changed := replace(def, 'and not e.public_hidden', 'and not e.public_hidden and e.audience = ''everyone''');
  if changed = def then raise exception 'is_site_event unchanged'; end if;
  execute changed;

  def := pg_get_functiondef('public.attendance_overview(date, date)'::regprocedure);
  changed := replace(def, 'and not public.event_list_open(e.id)', 'and not public.event_list_open(e.id)
    and e.audience = ''everyone''');
  if changed = def then raise exception 'attendance_overview unchanged'; end if;
  execute changed;

  def := pg_get_functiondef('public.open_slots()'::regprocedure);
  changed := replace(def, 'and not (e.cycle_id is null and e.type in (''special'', ''weekend_trip'') and e.source = ''platform'')',
                          'and not (e.cycle_id is null and e.type in (''special'', ''weekend_trip'') and e.source = ''platform'')
      and e.audience = ''everyone''');
  if changed = def then raise exception 'open_slots unchanged'; end if;
  execute changed;
end;
$$;

-- ── Making one, and running one again ─────────────────────────────────────────
create or replace function public.create_internal_event(
  title text,
  starts_at timestamptz,
  ends_at timestamptz default null,
  type public.event_type default 'standard',
  location text default null,
  ocs_needed integer default 1,
  helpers_needed integer default 1,
  capacity integer default null,
  description_deadline timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  id uuid;
begin
  if not (public.has_role('events') or public.is_internal_planner()) then
    raise exception 'HR, the Board or the Events team plan internal events' using errcode = '42501';
  end if;
  if coalesce(trim(title), '') = '' then
    raise exception 'Give it a name' using errcode = '22023';
  end if;
  if ends_at is not null and ends_at < starts_at then
    raise exception 'The end is before the start' using errcode = '22023';
  end if;
  if description_deadline is not null and description_deadline > starts_at then
    raise exception 'The description is due after the event starts' using errcode = '22023';
  end if;
  insert into public.events (title, type, audience, starts_at, ends_at, location, ocs_needed, helpers_needed, capacity, description_deadline, status, cycle_id, source, created_by)
  values (left(trim(title), 200), create_internal_event.type, 'members', create_internal_event.starts_at, create_internal_event.ends_at,
          nullif(trim(coalesce(location, '')), ''), greatest(1, coalesce(ocs_needed, 1)), greatest(0, coalesce(helpers_needed, 0)),
          create_internal_event.capacity, create_internal_event.description_deadline, 'draft', null, 'platform', public.auth_email())
  returning events.id into id;
  perform private.log('events', id::text, 'created_internal', id);
  return id;
end;
$$;
revoke all on function public.create_internal_event(text, timestamptz, timestamptz, public.event_type, text, integer, integer, integer, timestamptz) from public, anon;
grant execute on function public.create_internal_event(text, timestamptz, timestamptz, public.event_type, text, integer, integer, integer, timestamptz) to authenticated;

-- "Run it again": a draft on a new date with the same name, kind, place,
-- team size and format, in the same series; the pricing comes along as a
-- draft for the new OC to check and send. The description and the team do
-- not (the description editor offers the last run as a template; the
-- Playbook shows the last run's lessons).
create or replace function public.repeat_event(event uuid, starts_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  shift interval;
  series uuid;
  id uuid;
  b public.event_budgets;
begin
  select * into e from public.events x where x.id = event;
  if not found then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if not private.on_own_track(event) then
    raise exception 'Only weekend trips, special events and internal events are run again here – a month''s event comes back through the ideas' using errcode = '22023';
  end if;
  if not private.plans_event(e) then
    raise exception 'Only the event''s planners run it again' using errcode = '42501';
  end if;
  if repeat_event.starts_at <= now() then
    raise exception 'Pick a date ahead' using errcode = '22023';
  end if;
  shift := repeat_event.starts_at - e.starts_at;
  series := e.series_id;
  if series is null then
    insert into public.event_series (title) values (e.title) returning event_series.id into series;
    perform set_config('mesa.system_update', 'on', true);
    update public.events set series_id = series where events.id = e.id;
    perform set_config('mesa.system_update', 'off', true);
  end if;
  insert into public.events (title, type, audience, starts_at, ends_at, location, address_country, address_street, address_postal_code, address_city,
                             meeting_point, meeting_country, meeting_street, meeting_postal_code, meeting_city, meeting_time,
                             category_id, format_id, capacity, ocs_needed, helpers_needed, big, public_hidden,
                             description_deadline, status, cycle_id, series_id, source, created_by)
  values (e.title, e.type, e.audience, repeat_event.starts_at, e.ends_at + shift, e.location, e.address_country, e.address_street, e.address_postal_code, e.address_city,
          e.meeting_point, e.meeting_country, e.meeting_street, e.meeting_postal_code, e.meeting_city, e.meeting_time,
          e.category_id, e.format_id, e.capacity, e.ocs_needed, e.helpers_needed, e.big, e.public_hidden,
          case when e.description_deadline is not null then e.description_deadline + shift end, 'draft', null, series, 'platform', public.auth_email())
  returning events.id into id;
  select * into b from public.event_budgets x where x.event_id = event;
  if found then
    insert into public.event_budgets (event_id, price_cents, esncard_price_cents, expected_participants, expected_income_cents, costs, reason, status)
    values (id, b.price_cents, b.esncard_price_cents, b.expected_participants, b.expected_income_cents,
            -- Deposit dates move with the event.
            coalesce((select jsonb_agg(case when c ? 'due_on' then jsonb_set(c, '{due_on}', to_jsonb(to_char((c->>'due_on')::date + extract(day from shift)::int, 'YYYY-MM-DD'))) else c end)
                      from jsonb_array_elements(b.costs) c), '[]'::jsonb),
            b.reason, 'draft');
  end if;
  perform private.log('events', id::text, 'repeated', id, null, jsonb_build_object('from', event));
  return id;
end;
$$;
revoke all on function public.repeat_event(uuid, timestamptz) from public, anon;
grant execute on function public.repeat_event(uuid, timestamptz) to authenticated;
