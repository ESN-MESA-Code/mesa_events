-- ============================================================
-- MESA Events Platform – workspaces by series (2026-12-27)
--
-- Event Workspaces: category → series → edition ("Weekend Trips / Berlin / 2026 WiSe - 2026-10-23 Berlin"), no
-- semester folders any more. The photo drive keeps audience → semester → album.
--
-- * drive_series – the series, each in one of six fixed categories. Its folder is known by its id
--   (drive_containers, path "series:<id>"), never taken by its name: folder_choice is a folder somebody reviewed;
-- * the six category folders: drive_containers rows with the ids of the folders, set up with scripts/drive-series.sql;
-- * event_workspaces.series_id – chosen by the event's team (choose_event_series()), at any time in the planning.
--   Without one no folder is made (drive_problem "series");
-- * folders that exist already stay where they are. The app moves only what it placed itself; one that somebody
--   moves into a series' folder belongs to that series from then on.
--
-- * plan_doc_id – the team's Doc "Event plan and handover": made once, or one the team chose (choose_event_plan());
--   never written again. plan_found: Docs that may be it, for the team to say; plan_ignored: those that are not;
-- * wanted_name – the name the event asked for last; folder_path is what the folder is called.
--
-- Only adds.
-- ============================================================

create table public.drive_series (
  id            uuid primary key default gen_random_uuid(),
  category      text not null constraint drive_series_category_check
    check (category in ('Network Events', 'Internal Events', 'Weekend Trips', 'Hikes', 'Day Trips', 'Local Events')),
  name          text not null constraint drive_series_name_check
    check (length(name) between 1 and 100 and name = btrim(regexp_replace(name, '\s+', ' ', 'g')) and name !~ '[\\/]'),
  -- An existing folder a person said is this series' (choose_series_folder(), scripts/drive-series.sql).
  folder_choice text,
  created_at    timestamptz not null default now(),
  created_by    text default public.auth_email()
);
create unique index drive_series_name_idx on public.drive_series (category, lower(name));
create unique index drive_series_folder_idx on public.drive_series (folder_choice) where folder_choice is not null;
alter table public.drive_series enable row level security;
revoke all on public.drive_series from anon, authenticated;
grant select (id, category, name) on public.drive_series to authenticated;
grant select, insert, update, delete on public.drive_series to service_role;
create policy "Members read series" on public.drive_series for select to authenticated using (public.is_workspace_member());

-- One folder is one container: a category, a semester or a series.
create unique index drive_containers_folder_idx on public.drive_containers (root_id, folder_id) where folder_id is not null;

alter table public.event_workspaces
  add column series_id uuid references public.drive_series(id) on delete restrict,
  drop constraint event_workspaces_problem_check,
  add constraint event_workspaces_problem_check
    check (drive_problem in ('missing', 'trashed', 'moved_out', 'no_access', 'conflict', 'ambiguous', 'namesake', 'access', 'shared', 'series', 'series_folder'));
alter table public.event_workspaces
  add column plan_doc_id text,
  add column plan_found jsonb not null default '[]',
  add column plan_ignored text[] not null default '{}',
  add column wanted_name text;
alter table public.event_photo_folders
  add column wanted_name text,
  -- The folder whose name the app wrote itself: only there it adds or changes the type ("… (Culture)"). A stored path does
  -- not prove that: the name may be a person's, or from the previous version.
  add column app_named_id text,
  drop constraint event_photo_folders_problem_check,
  add constraint event_photo_folders_problem_check
    check (drive_problem in ('missing', 'trashed', 'moved_out', 'no_access', 'conflict', 'ambiguous', 'namesake', 'access', 'name_taken', 'guests', 'restricted', 'place'));
create index event_workspaces_series_idx on public.event_workspaces (series_id);
grant select (series_id, plan_found) on public.event_workspaces to authenticated;

-- ── Which series an event belongs to ────────────────────────────────────────
-- An existing series (its id), or a category and a name: the series of that name, made if there is none.
create function public.choose_event_series(event uuid, series uuid default null, new_category text default null, new_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  s public.drive_series;
  was uuid;
  clean constant text := btrim(regexp_replace(translate(coalesce(new_name, ''), '\/', '--'), '\s+', ' ', 'g'));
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
  if series is null then
    if new_category is null or new_category not in ('Network Events', 'Internal Events', 'Weekend Trips', 'Hikes', 'Day Trips', 'Local Events') then
      raise exception 'Choose a category' using errcode = '22023';
    end if;
    if length(clean) not between 1 and 100 then
      raise exception 'The series needs a name of at most 100 characters' using errcode = '22023';
    end if;
    insert into public.drive_series (category, name) values (new_category, clean) on conflict do nothing;
    select * into s from public.drive_series d where d.category = new_category and lower(d.name) = lower(clean);
  else
    select * into s from public.drive_series d where d.id = series;
    if not found then
      raise exception 'No such series' using errcode = '22023';
    end if;
  end if;
  insert into public.event_workspaces (event_id) values (event) on conflict (event_id) do nothing;
  select w.series_id into was from public.event_workspaces w where w.event_id = event for update;
  update public.event_workspaces w set
    series_id = s.id,
    candidate_id = case when w.drive_problem in ('series', 'series_folder') then null else w.candidate_id end,
    candidate_url = case when w.drive_problem in ('series', 'series_folder') then null else w.candidate_url end,
    drive_problem = case when w.drive_problem in ('series', 'series_folder') then null else w.drive_problem end
  where w.event_id = event;
  perform private.log('event_workspaces', event::text, 'update', event, e.cycle_id, jsonb_build_object('series', s.category || ' / ' || s.name, 'was', was));
  if e.status in ('confirmed', 'understaffed', 'completed') then
    perform private.enqueue_workspace_sync(event, '0');
  end if;
  -- "Next: choose the series" in the event's Chat space.
  perform private.enqueue_chat_status(event);
  return s.id;
end;
$$;
revoke all on function public.choose_event_series(uuid, uuid, text, text) from public, anon;
grant execute on function public.choose_event_series(uuid, uuid, text, text) to authenticated;

-- Drive has a folder of the series' name that the app did not make: the Events team says that it is the series'.
create function public.choose_series_folder(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.event_workspaces;
  other record;
begin
  if not public.has_role('events') then
    raise exception 'Only the Events team decides this' using errcode = '42501';
  end if;
  select * into w from public.event_workspaces x where x.event_id = event for update;
  if not found or w.drive_problem is distinct from 'series_folder' or w.candidate_id is null or w.series_id is null then
    raise exception 'There is no folder to take over' using errcode = '22023';
  end if;
  update public.drive_series set folder_choice = w.candidate_id where id = w.series_id;
  perform private.log('event_workspaces', event::text, 'update', event, null, jsonb_build_object('series_folder', w.candidate_id));
  -- Every event that waits for this folder goes on.
  for other in select x.event_id as id from public.event_workspaces x where x.series_id = w.series_id and x.drive_problem = 'series_folder' loop
    update public.event_workspaces set drive_problem = null, candidate_id = null, candidate_url = null where event_id = other.id;
    perform private.enqueue_workspace_sync(other.id, '0');
  end loop;
exception when unique_violation then
  raise exception 'That folder belongs to another series' using errcode = '22023';
end;
$$;
revoke all on function public.choose_series_folder(uuid) from public, anon;
grant execute on function public.choose_series_folder(uuid) to authenticated;

-- ── A folder or Doc made again: the plan too ────────────────────────────────
do $$
declare
  folder text := pg_get_functiondef('public.resolve_event_folder(uuid, text, text)'::regprocedure);
  file text := pg_get_functiondef('public.resolve_event_file(uuid, text)'::regprocedure);
begin
  if position('description_doc_id = null, info_doc_id = null' in folder) = 0 or position('folder_path = null' in folder) = 0
     or position('(''description'', ''info'', ''photos_link'') or problem is null or problem not in (''missing'', ''unknown'')' in file) = 0
     or position('    pending_files = pending_files - file_kind,' in file) = 0 then
    raise exception 'resolve_event_folder() or resolve_event_file() looks different than expected';
  end if;
  folder := replace(folder, 'description_doc_id = null, info_doc_id = null', 'description_doc_id = null, plan_doc_id = null, plan_found = ''[]'', info_doc_id = null');
  execute replace(folder, 'folder_path = null', 'folder_path = null, wanted_name = null');
  file := replace(file, '(''description'', ''info'', ''photos_link'') or problem is null or problem not in (''missing'', ''unknown'')',
                  '(''description'', ''info'', ''photos_link'', ''plan'') or problem is null or not (problem in (''missing'', ''unknown'') or (file_kind = ''plan'' and problem in (''trashed'', ''moved_out'', ''conflict'', ''kind'', ''choose'', ''readonly'')))');
  execute replace(file, '    pending_files = pending_files - file_kind,', '    plan_doc_id = case when file_kind = ''plan'' then null else plan_doc_id end,
    -- What was there is not the plan: only so is another one made.
    plan_ignored = case when file_kind = ''plan'' then array_remove(plan_ignored || plan_doc_id || array(select f ->> ''id'' from jsonb_array_elements(plan_found) f), null) else plan_ignored end,
    plan_found = case when file_kind = ''plan'' then ''[]'' else plan_found end,
    pending_files = pending_files - file_kind,');
end;
$$;

-- One the team has already, wherever in the workspace: by its id. The app only links it (the job checks what it is).
create function public.choose_event_plan(event uuid, file_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.has_role('events') or public.is_event_staff(event)) then
    raise exception 'Only the event''s OC and helpers (or the Events team) do this' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') then
    raise exception 'The workspace is made for running events' using errcode = '22023';
  end if;
  if file_id is null or file_id !~ '^[A-Za-z0-9_-]{8,100}$' then
    raise exception 'That is no document' using errcode = '22023';
  end if;
  update public.event_workspaces set
    plan_doc_id = file_id, plan_found = '[]', plan_ignored = array_remove(plan_ignored, file_id),
    pending_files = pending_files - 'plan', file_problems = file_problems - 'plan'
  where event_id = event and folder_id is not null;
  if not found then
    raise exception 'The event has no workspace yet' using errcode = '22023';
  end if;
  perform private.log('event_workspaces', event::text, 'update', event, e.cycle_id, jsonb_build_object('plan', 'chosen'));
  perform private.enqueue_workspace_sync(event, '0');
end;
$$;
revoke all on function public.choose_event_plan(uuid, text) from public, anon;
grant execute on function public.choose_event_plan(uuid, text) to authenticated;

-- The plan of another run is copied only when somebody asks for it. (The version before calls it without the third.)
do $$
declare
  def text := pg_get_functiondef('public.copy_workspace_material(uuid, uuid)'::regprocedure);
begin
  if position('(event uuid, from_event uuid)' in def) = 0 or position('''from_event_id'', from_event)' in def) = 0 or position(''':'' || from_event,' in def) = 0 then
    raise exception 'copy_workspace_material() looks different than expected';
  end if;
  drop function public.copy_workspace_material(uuid, uuid);
  def := replace(def, '(event uuid, from_event uuid)', '(event uuid, from_event uuid, with_plan boolean default false)');
  def := replace(def, '''from_event_id'', from_event)', '''from_event_id'', from_event, ''with_plan'', coalesce(with_plan, false))');
  execute replace(def, ''':'' || from_event,', ''':'' || from_event || case when with_plan then '':plan'' else '''' end,');
end;
$$;
revoke all on function public.copy_workspace_material(uuid, uuid, boolean) from public, anon;
grant execute on function public.copy_workspace_material(uuid, uuid, boolean) to authenticated, service_role;

-- ── The Events team's list, and "Reset demo data" ───────────────────────────
do $$
declare
  def text := pg_get_functiondef('public.drive_repairs()'::regprocedure);
  wipe text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
begin
  if position('w.drive_problem in (''conflict'', ''namesake'')' in def) = 0 or position('''drive_old_exports'',' in wipe) = 0 then
    raise exception 'drive_repairs() or staging_wipe_lists() looks different than expected';
  end if;
  if position('f.drive_problem = ''guests''' in def) = 0 then
    raise exception 'drive_repairs() looks different than expected';
  end if;
  def := replace(def, 'f.drive_problem = ''guests''', 'f.drive_problem in (''guests'', ''restricted'', ''place'')');
  execute replace(def, 'w.drive_problem in (''conflict'', ''namesake'')', 'w.drive_problem in (''conflict'', ''namesake'', ''series'', ''series_folder'')');
  execute replace(wipe, '''drive_old_exports'',', '''drive_old_exports'', ''drive_series'',');
end;
$$;
