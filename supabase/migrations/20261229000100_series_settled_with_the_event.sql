-- The series is settled when an event is made (2026-12-29), by whoever plans it: the Events team, or HR and the Board for
-- a members' event. Every event is in a series; a new one starts its own, because nobody knows the first time whether it
-- comes back. The event's page does not ask for it any more, so this always finds an answer:
-- * the series picked, else the one of that name (one merged into another: that other one), else a new one;
-- * "apart": a series of its own whatever the name; a taken name gets a number;
-- * a series whose place in Drive is another series' gets a place of the same name with a number.
-- `earlier`: past events of the same name without a series (imported ones), which join it.
-- What is settled stays: a second call changes nothing.

-- A merged series points to the one that took it over, so that its name leads there and a merge is not undone by the next event.
alter table public.event_formats add column merged_into uuid references public.event_formats(id) on delete set null;

create function public.settle_event_series(event uuid, new_category text, new_name text, apart boolean default false, earlier uuid[] default '{}')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  w public.event_workspaces;
  f public.event_formats;
  s public.drive_series;
  owner uuid;
  taken boolean;
  -- Nothing to do in Drive: an imported event, or one whose folder has its place.
  placed boolean;
  alone constant boolean := coalesce(apart, false);
  base text;
  clean text;
  n int := 1;
begin
  select * into e from public.events x where x.id = event for update;
  if not found then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (coalesce(auth.role(), '') = 'service_role' or private.plans_event(e)) then
    raise exception 'Only the event''s planners settle its series' using errcode = '42501';
  end if;
  if e.status in ('cancelled', 'dropped') then
    raise exception 'This event does not take place' using errcode = '22023';
  end if;
  if e.source = 'platform' then
    insert into public.event_workspaces (event_id) values (event) on conflict (event_id) do nothing;
    select * into w from public.event_workspaces x where x.event_id = event for update;
  end if;
  placed := e.source <> 'platform' or w.series_id is not null or w.folder_path is not null;
  if placed and e.format_id is not null then
    return e.format_id;
  end if;

  base := btrim(left(btrim(regexp_replace(translate(coalesce(new_name, ''), '\/', '--'), '\s+', ' ', 'g')), 90));
  if e.format_id is not null then
    select * into f from public.event_formats x where x.id = e.format_id for update;
  else
    if base = '' then
      raise exception 'It needs a name' using errcode = '22023';
    end if;
    if not alone then
      select * into f from public.event_formats x where lower(x.name) = lower(base);
      while f.merged_into is not null and not f.active and n < 20 loop
        select * into f from public.event_formats x where x.id = f.merged_into;
        n := n + 1;
      end loop;
      n := 1;
    end if;
    while f.id is null loop
      insert into public.event_formats (name, category_id, type, helpers_needed)
      values (base || case when n > 1 then ' (' || n || ')' else '' end, e.category_id, e.type, e.helpers_needed)
      on conflict (lower(name)) do nothing returning * into f;
      if f.id is null and not alone then
        -- Somebody else has just made it.
        select * into f from public.event_formats x where lower(x.name) = lower(base);
      end if;
      n := n + 1;
    end loop;
    select * into f from public.event_formats x where x.id = f.id for update;
  end if;

  if placed then
    -- The place its folder has already is the series' too, if it is nobody's.
    if f.drive_series_id is null and w.series_id is not null and not exists (select 1 from public.event_formats x where x.drive_series_id = w.series_id) then
      update public.event_formats set drive_series_id = w.series_id where id = f.id;
    end if;
  elsif f.drive_series_id is not null then
    select * into s from public.drive_series d where d.id = f.drive_series_id;
  else
    if new_category is null or new_category not in ('Network Events', 'Internal Events', 'Weekend Trips', 'Hikes', 'Day Trips', 'Local Events') then
      raise exception 'Choose where it belongs in Drive' using errcode = '22023';
    end if;
    base := btrim(left(btrim(regexp_replace(translate(f.name, '\/', '--'), '\s+', ' ', 'g')), 90));
    n := 1;
    loop
      clean := base || case when n > 1 then ' (' || n || ')' else '' end;
      insert into public.drive_series (category, name) values (new_category, clean) on conflict do nothing;
      select * into s from public.drive_series d where d.category = new_category and lower(d.name) = lower(clean) for update;
      select x.id into owner from public.event_formats x where x.drive_series_id = s.id;
      taken := exists (select 1 from public.event_workspaces x where x.series_id = s.id);
      exit when owner is null and not (taken and alone);
      n := n + 1;
    end loop;
    update public.event_formats set drive_series_id = s.id where id = f.id;
  end if;
  update public.event_formats set active = true, merged_into = null where id = f.id and not active;

  perform set_config('mesa.system_update', 'on', true);
  perform set_config('mesa.series_chosen', 'on', true);
  if e.format_id is distinct from f.id then
    update public.events set format_id = f.id, category_id = coalesce(category_id, f.category_id) where id = event;
  end if;
  if not alone then
    update public.events x set format_id = f.id
     where x.format_id is null and x.id <> event
       and ((x.id = any(coalesce(earlier, '{}')) and x.starts_at < now()) or exists (select 1 from public.event_workspaces y where y.event_id = x.id and y.series_id = s.id));
  end if;
  perform set_config('mesa.series_chosen', 'off', true);
  perform set_config('mesa.system_update', 'off', true);
  if not placed then
    -- (The series' new place may have reached the event already, series_on_place().)
    update public.event_workspaces x set
      series_id = s.id,
      candidate_id = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_id end,
      candidate_url = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_url end,
      drive_problem = case when x.drive_problem in ('series', 'series_folder') then null else x.drive_problem end
    where x.event_id = event;
    perform private.log('event_workspaces', event::text, 'update', event, e.cycle_id, jsonb_build_object('series', s.category || ' / ' || s.name, 'was', null));
    if private.event_ahead(e) and e.status in ('confirmed', 'understaffed') then
      perform private.enqueue_workspace_sync(event, '0');
    end if;
  end if;
  return f.id;
end;
$$;
revoke all on function public.settle_event_series(uuid, text, text, boolean, uuid[]) from public, anon;
grant execute on function public.settle_event_series(uuid, text, text, boolean, uuid[]) to authenticated, service_role;

-- merge_formats() (20261227000300, 20261227000400): the hidden one now points to the other.
do $$
declare
  def text := pg_get_functiondef('public.merge_formats(uuid, uuid)'::regprocedure);
  old constant text := 'update public.event_formats set active = false where id = from_format;';
begin
  if (length(def) - length(replace(def, old, ''))) <> length(old) then
    raise exception 'merge_formats() looks different than expected';
  end if;
  execute replace(def, old, 'update public.event_formats set merged_into = null where id = into_format and merged_into is not null;
  update public.event_formats set active = false, merged_into = into_format where id = from_format;');
end;
$$;
