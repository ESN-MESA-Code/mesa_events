-- ============================================================
-- MESA Events Platform – one list of series (2026-12-27)
--
-- "Which event is it a run of?" had two answers: the format (2026-11-01: last description, earlier runs, Playbook) and
-- the series of the workspace drive. Now there is one, called "Series" on every screen:
--
-- * event_formats is the list of series. The table and events.format_id keep their names: the version before reads
--   them during the release;
-- * event_formats.drive_series_id – its place in Drive, one each. drive_series is the list of places: those of the
--   series, and those of events that happen once;
-- * an event ahead gets the place of its series by itself (private.follow_series()). Only a series without one, or an event
--   without a series, is asked about (choose_event_series()).
--
-- Only adds; choose_event_series() is replaced (not released before).
-- ============================================================

alter table public.event_formats add column drive_series_id uuid references public.drive_series(id) on delete set null;
create unique index event_formats_drive_series_idx on public.event_formats (drive_series_id) where drive_series_id is not null;
-- What its public photo albums say in brackets ("2026-11-25 Ballet (Culture)"); null: the app takes it from the place or the
-- event's category (lib/albumType.ts, the same list).
alter table public.event_formats add column album_type text
  check (album_type in ('Social', 'Culture', 'Sport', 'Party', 'Hike', 'Day Trip', 'Weekend Trip', 'Social Impact'));
-- The place is set by the functions below only.
revoke insert, update on public.event_formats from authenticated;
grant insert (id, name, category_id, type, helpers_needed, location, meeting_point, active, created_by, album_type),
      update (name, category_id, type, helpers_needed, location, meeting_point, active, album_type) on public.event_formats to authenticated;

-- ── A folder afterwards only on request ─────────────────────────────────────
-- Once an event has started or is over, a waiting job, a retry or a change makes no workspace any more. Its OC or the
-- Events team may still ask for one: that is noted here, until the folder is there.
alter table public.event_workspaces add column asked_for boolean not null default false;

create function private.event_ahead(e public.events)
returns boolean
language sql
stable
set search_path = ''
as $$
  select e.starts_at > now() and e.status not in ('completed', 'cancelled', 'dropped')
$$;
revoke all on function private.event_ahead(public.events) from public, anon, authenticated;

-- Asked for in one place, not in another: whoever or whatever changes the place, the request ends.
create function private.request_ends_with_place()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.asked_for := false;
  return new;
end;
$$;
revoke all on function private.request_ends_with_place() from public, anon, authenticated;
create trigger request_ends_with_place before update on public.event_workspaces
  for each row when (old.series_id is distinct from new.series_id) execute function private.request_ends_with_place();

-- "Refresh" and "Create it now".
create or replace function public.request_workspace_sync(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  w public.event_workspaces;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.is_event_staff(event) or public.has_role('events')) then
    raise exception 'Only the event''s OC and helpers (or the Events team) do this' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') then
    raise exception 'The workspace is made for running events' using errcode = '22023';
  end if;
  if not private.event_ahead(e) then
    select * into w from public.event_workspaces x where x.event_id = event for update;
    if w.folder_id is null then
      if not (public.is_event_oc(event) or public.has_role('events')) then
        raise exception 'The event has started: its OC or the Events team asks for a folder' using errcode = '42501';
      end if;
      if w.series_id is null then
        raise exception 'Choose the series first' using errcode = '22023';
      end if;
      update public.event_workspaces set asked_for = true where event_id = event;
    end if;
  end if;
  perform private.enqueue_workspace_sync(event, '0');
end;
$$;

-- "Make a new one" is such a request too.
do $$
declare
  def text := pg_get_functiondef('public.resolve_event_folder(uuid, text, text)'::regprocedure);
  a constant text := '      raise exception ''There is nothing to make again'' using errcode = ''22023'';
    end if;
';
  b constant text := 'allow_namesake = true, candidate_id = null, candidate_url = null, drive_problem = null,
        description_doc_id';
begin
  if (length(def) - length(replace(def, a, ''))) <> length(a) or (length(def) - length(replace(def, b, ''))) <> length(b) then
    raise exception 'resolve_event_folder() looks different than expected';
  end if;
  def := replace(def, a, a || '    if folder_kind = ''workspace'' and not private.event_ahead(e) and not (public.is_event_oc(event) or public.has_role(''events'')) then
      raise exception ''The event has started: its OC or the Events team asks for a folder'' using errcode = ''42501'';
    end if;
');
  execute replace(def, b, 'asked_for = not private.event_ahead(e), ' || b);
end;
$$;

-- Looked at again in the moment the folder gets its id.
do $$
declare
  def text := pg_get_functiondef('public.drive_reserve(uuid, text, text, uuid, text)'::regprocedure);
  a constant text := '  for share;
';
begin
  if (length(def) - length(replace(def, a, ''))) <> length(a) then
    raise exception 'drive_reserve() looks different than expected';
  end if;
  execute replace(def, a, '    and (folder_kind <> ''workspace'' or private.event_ahead(e) or exists (select 1 from public.event_workspaces x where x.event_id = event and x.asked_for))
' || a);
end;
$$;

-- ── The place follows the series ────────────────────────────────────────────
-- Only for events ahead: nothing is made or moved in Drive for one that has started, unless somebody asks for it.
create function private.follow_series(event uuid, waiting_only boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  w public.event_workspaces;
  place uuid;
  lies uuid;
  ahead boolean;
begin
  select * into e from public.events x where x.id = event;
  if not found or e.source <> 'platform' then
    return;
  end if;
  ahead := private.event_ahead(e);
  select f.drive_series_id into place from public.event_formats f where f.id = e.format_id;
  select * into w from public.event_workspaces x where x.event_id = event for update;
  if w.series_id = place or (waiting_only and w.series_id is not null) then
    return;
  end if;
  if place is null or not ahead then
    -- No series any more, one whose place nobody has said, or an event that nothing is moved for: the place of before
    -- is not this one's. It counts as in the series' folder it is known to lie in; else as in none, and the app looks
    -- where it is (a folder that was asked for and never confirmed), or asks again. Nothing is made meanwhile.
    if w.series_id is null then
      return;
    end if;
    if w.folder_id is not null then
      select substr(c.path, 8)::uuid into lies from public.drive_containers c where c.folder_id = w.parent_id and c.path like 'series:%' limit 1;
    end if;
    if lies is not distinct from w.series_id then
      return;
    end if;
    update public.event_workspaces set series_id = lies where event_id = event;
    if ahead then
      if lies is null and (w.folder_id is not null or w.reserved_id is not null) and e.status in ('confirmed', 'understaffed') then
        perform private.enqueue_workspace_sync(event, '0');
      end if;
      perform private.enqueue_chat_status(event);
    end if;
    return;
  end if;
  -- A folder from before the series stays where it is.
  if w.folder_path is not null and w.series_id is null then
    return;
  end if;
  insert into public.event_workspaces (event_id) values (event) on conflict (event_id) do nothing;
  update public.event_workspaces x set
    series_id = place,
    candidate_id = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_id end,
    candidate_url = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_url end,
    drive_problem = case when x.drive_problem in ('series', 'series_folder') then null else x.drive_problem end
  where x.event_id = event;
  -- scripts/drive-series.sql only says what belongs where: no folder is made and no message changed by that.
  if coalesce(current_setting('mesa.binding_load', true), '') = 'on' then
    return;
  end if;
  if e.status in ('confirmed', 'understaffed') then
    perform private.enqueue_workspace_sync(event, '0');
  end if;
  perform private.enqueue_chat_status(event);
end;
$$;
revoke all on function private.follow_series(uuid, boolean) from public, anon, authenticated;

create function private.series_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- (choose_event_series() has said the place itself.)
  if coalesce(current_setting('mesa.series_chosen', true), '') <> 'on'
     and ((tg_op = 'INSERT' and new.format_id is not null) or (tg_op = 'UPDATE' and new.format_id is distinct from old.format_id)) then
    perform private.follow_series(new.id);
  end if;
  return null;
end;
$$;
revoke all on function private.series_on_event() from public, anon, authenticated;
create trigger series_on_event after insert or update of format_id on public.events
  for each row execute function private.series_on_event();

-- A series gets its place: every run that waits for one goes on. Runs that have a place keep it.
create function private.series_on_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  run record;
begin
  if new.drive_series_id is not null and new.drive_series_id is distinct from old.drive_series_id then
    for run in select x.id from public.events x where x.format_id = new.id loop
      perform private.follow_series(run.id, true);
    end loop;
  end if;
  return null;
end;
$$;
revoke all on function private.series_on_place() from public, anon, authenticated;
create trigger series_on_place after update of drive_series_id on public.event_formats
  for each row execute function private.series_on_place();

-- Another type: the albums the app still renames for that (lib/jobs/driveFolders.ts, the same rule) are looked at: public,
-- taking place or at most 14 days over, called by the app.
create function private.albums_to_retype(format uuid)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  select e.id from public.events e join public.event_photo_folders p on p.event_id = e.id
  where e.format_id = format and e.source = 'platform' and e.audience <> 'members' and e.status in ('confirmed', 'understaffed', 'completed')
    and coalesce(e.ends_at, e.starts_at) > now() - interval '14 days' and p.folder_id is not null and p.app_named_id = p.folder_id
$$;
revoke all on function private.albums_to_retype(uuid) from public, anon, authenticated;

-- How many that are for each series, said before somebody changes a type or merges: the candidates for another type. (The
-- app leaves network events out, and a merge also has other folders looked at.)
create function public.album_rename_counts()
returns table (format_id uuid, albums integer)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, n.albums from public.event_formats f
  cross join lateral (select count(*)::integer as albums from private.albums_to_retype(f.id)) n
  where public.has_role('events') and n.albums > 0
$$;
revoke all on function public.album_rename_counts() from public, anon;
grant execute on function public.album_rename_counts() to authenticated;

create function private.album_type_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  if coalesce(current_setting('mesa.binding_load', true), '') = 'on' then
    return null;
  end if;
  for e in
    select a as id from private.albums_to_retype(new.id) a
  loop
    perform private.enqueue_job('drive.ensure_folder', jsonb_build_object('event_id', e.id), 'drive.ensure_folder:' || e.id, e.id, true);
  end loop;
  return null;
end;
$$;
revoke all on function private.album_type_changed() from public, anon, authenticated;
create trigger album_type_changed after update on public.event_formats
  for each row when (old.album_type is distinct from new.album_type) execute function private.album_type_changed();

-- ── The team says it ────────────────────────────────────────────────────────
-- A series there is (with the area in Drive, if it has no place yet), a new one by its name, or an event that happens
-- once: a place of its own, no series. The event's OC and the Events team may change it while the event is ahead: its
-- folder moves along. A helper says it only where nothing is said yet, and nothing that concerns other events.
drop function public.choose_event_series(uuid, uuid, text, text);
create function public.choose_event_series(event uuid, series uuid default null, new_category text default null, new_name text default null, once boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  f public.event_formats;
  s public.drive_series;
  owner public.event_formats;
  w public.event_workspaces;
  may constant boolean := public.has_role('events') or public.is_event_oc(event);
  only_once constant boolean := coalesce(once, false);
  ahead boolean;
  clean text := btrim(regexp_replace(translate(coalesce(new_name, ''), '\/', '--'), '\s+', ' ', 'g'));
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.has_role('events') or public.is_event_staff(event)) then
    raise exception 'Only the event''s OC and helpers (or the Events team) do this' using errcode = '42501';
  end if;
  if e.source <> 'platform' or e.status in ('cancelled', 'dropped') then
    raise exception 'This event does not take place' using errcode = '22023';
  end if;
  ahead := private.event_ahead(e);
  if only_once and series is not null then
    raise exception 'Either a run of a series, or an event that happens once' using errcode = '22023';
  end if;
  insert into public.event_workspaces (event_id) values (event) on conflict (event_id) do nothing;
  select * into w from public.event_workspaces x where x.event_id = event for update;
  if series is not null then
    select * into f from public.event_formats x where x.id = series for update;
    if not found then
      raise exception 'No such series' using errcode = '22023';
    end if;
    clean := btrim(left(btrim(regexp_replace(translate(f.name, '\/', '--'), '\s+', ' ', 'g')), 100));
  elsif length(clean) not between 1 and 100 then
    raise exception 'It needs a name of at most 100 characters' using errcode = '22023';
  elsif not only_once then
    select * into f from public.event_formats x where lower(x.name) = lower(clean) for update;
  end if;

  if not may and not ahead then
    raise exception 'The event has started: its OC or the Events team says it' using errcode = '42501';
  end if;
  if not may and (w.series_id is not null or w.folder_id is not null or w.reserved_id is not null or (e.format_id is not null and e.format_id is distinct from f.id)) then
    raise exception 'Only the event''s OC or the Events team changes the series' using errcode = '42501';
  end if;
  if not may and f.id is not null and (f.drive_series_id is null or not f.active) then
    raise exception 'This one concerns other events too: the event''s OC or the Events team chooses it' using errcode = '42501';
  end if;

  if f.drive_series_id is not null then
    select * into s from public.drive_series d where d.id = f.drive_series_id;
    if series is null and new_category is distinct from s.category then
      raise exception 'There is a series with this name in "%": choose it from the list', s.category using errcode = '22023';
    end if;
  else
    if new_category is null or new_category not in ('Network Events', 'Internal Events', 'Weekend Trips', 'Hikes', 'Day Trips', 'Local Events') then
      raise exception 'Choose where it belongs in Drive' using errcode = '22023';
    end if;
    insert into public.drive_series (category, name) values (new_category, clean) on conflict do nothing;
    select * into s from public.drive_series d where d.category = new_category and lower(d.name) = lower(clean) for update;
    -- What another event has for itself (it happens once) is nobody else's, whatever this one is. It becomes a series
    -- where that is known: on the other event, by its own team.
    if s.id is distinct from w.series_id and exists (select 1 from public.event_workspaces x where x.series_id = s.id)
       and not exists (select 1 from public.event_formats x where x.drive_series_id = s.id) then
      raise exception 'Another event that happens once has this name in Drive. Take another name – or, if this is a run of it, first say there that it may come again' using errcode = '22023';
    end if;
    select * into owner from public.event_formats x where x.drive_series_id = s.id;
    if found then
      raise exception 'That place in Drive belongs to the series "%": choose it from the list', owner.name using errcode = '22023';
    end if;
  end if;
  if (w.folder_id is not null or w.reserved_id is not null) and w.series_id is distinct from s.id and not ahead then
    raise exception 'The event has started: its folder stays where it is' using errcode = '22023';
  end if;
  if not only_once then
    if f.id is null then
      insert into public.event_formats (name, category_id, type, helpers_needed, drive_series_id) values (clean, e.category_id, e.type, e.helpers_needed, s.id) returning * into f;
    else
      update public.event_formats set drive_series_id = s.id, active = true where id = f.id and (drive_series_id is null or not active);
    end if;
  end if;

  update public.event_workspaces x set
    series_id = s.id,
    candidate_id = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_id end,
    candidate_url = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_url end,
    drive_problem = case when x.drive_problem in ('series', 'series_folder') then null else x.drive_problem end
  where x.event_id = event;
  -- (The category stays the Events team's.)
  if e.format_id is distinct from f.id then
    perform set_config('mesa.system_update', 'on', true);
    perform set_config('mesa.series_chosen', 'on', true);
    update public.events set format_id = f.id, category_id = coalesce(category_id, f.category_id) where id = event;
    perform set_config('mesa.series_chosen', 'off', true);
    perform set_config('mesa.system_update', 'off', true);
  end if;
  perform private.log('event_workspaces', event::text, 'update', event, e.cycle_id, jsonb_build_object('series', s.category || ' / ' || s.name, 'was', w.series_id, 'once', only_once));
  -- Afterwards only the place is noted: a folder is made when somebody asks for it (request_workspace_sync()).
  if ahead and e.status in ('confirmed', 'understaffed') then
    perform private.enqueue_workspace_sync(event, '0');
  end if;
  -- "Next: choose the series" in the event's Chat space.
  perform private.enqueue_chat_status(event);
  return s.id;
end;
$$;
revoke all on function public.choose_event_series(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.choose_event_series(uuid, uuid, text, text, boolean) to authenticated;

-- ── Two series into one ─────────────────────────────────────────────────────
-- The place goes along if the other has none. Have both one, the runs ahead move to that of the one that stays.
create or replace function public.merge_formats(from_format uuid, into_format uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
  place uuid;
begin
  if not public.has_role('events') then
    raise exception 'Only the Events team merges series' using errcode = '42501';
  end if;
  if from_format = into_format or not exists (select 1 from public.event_formats where id = into_format) then
    raise exception 'Pick another series to merge into' using errcode = '22023';
  end if;
  perform 1 from public.event_formats where id in (from_format, into_format) order by id for update;
  select drive_series_id into place from public.event_formats where id = from_format;
  if place is not null and exists (select 1 from public.event_formats where id = into_format and drive_series_id is null) then
    update public.event_formats set drive_series_id = null where id = from_format;
    update public.event_formats set drive_series_id = place where id = into_format;
  end if;
  -- The type of the albums too.
  update public.event_formats t set album_type = f.album_type from public.event_formats f where t.id = into_format and f.id = from_format and t.album_type is null and f.album_type is not null;
  update public.events set format_id = into_format where format_id = from_format;
  get diagnostics n = row_count;
  update public.event_ideas set format_id = into_format where format_id = from_format;
  update public.event_formats set active = false where id = from_format;
  return n;
end;
$$;

-- What the Events team reads when somebody else tries.
do $$
declare
  def text := pg_get_functiondef('public.guard_event_sorting()'::regprocedure);
begin
  if position('changes the category and format' in def) = 0 then
    raise exception 'guard_event_sorting() looks different than expected';
  end if;
  execute replace(def, 'changes the category and format', 'changes the category and series');
end;
$$;
