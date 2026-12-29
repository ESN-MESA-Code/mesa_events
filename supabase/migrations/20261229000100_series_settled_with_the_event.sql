-- The series is settled when an event is made (2026-12-29), by whoever plans it: the Events team, or HR and the Board for
-- a members' event. The event's page does not ask for it any more, so this always finds an answer:
-- * a series whose place in Drive is another series' gets a place of the same name with a number;
-- * an event that comes back under the name of one that happened once makes both a series ("Run it again");
-- * one that happens once and finds its name taken gets a place with a number.
-- What is settled stays: a second call changes nothing.
create function public.settle_event_series(event uuid, new_category text, new_name text, comes_back boolean default false)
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
  again constant boolean := coalesce(comes_back, false);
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
  if e.source <> 'platform' or e.status in ('cancelled', 'dropped') then
    raise exception 'This event does not take place' using errcode = '22023';
  end if;
  insert into public.event_workspaces (event_id) values (event) on conflict (event_id) do nothing;
  select * into w from public.event_workspaces x where x.event_id = event for update;
  if w.series_id is not null or w.folder_path is not null then
    return w.series_id;
  end if;

  base := btrim(left(btrim(regexp_replace(translate(coalesce(new_name, ''), '\/', '--'), '\s+', ' ', 'g')), 90));
  if e.format_id is not null then
    select * into f from public.event_formats x where x.id = e.format_id for update;
    base := btrim(left(btrim(regexp_replace(translate(f.name, '\/', '--'), '\s+', ' ', 'g')), 90));
  elsif again then
    select * into f from public.event_formats x where lower(x.name) = lower(base) for update;
  end if;
  if base = '' then
    raise exception 'It needs a name' using errcode = '22023';
  end if;

  if f.drive_series_id is not null then
    select * into s from public.drive_series d where d.id = f.drive_series_id;
  else
    if new_category is null or new_category not in ('Network Events', 'Internal Events', 'Weekend Trips', 'Hikes', 'Day Trips', 'Local Events') then
      raise exception 'Choose where it belongs in Drive' using errcode = '22023';
    end if;
    loop
      clean := base || case when n > 1 then ' (' || n || ')' else '' end;
      insert into public.drive_series (category, name) values (new_category, clean) on conflict do nothing;
      select * into s from public.drive_series d where d.category = new_category and lower(d.name) = lower(clean) for update;
      select x.id into owner from public.event_formats x where x.drive_series_id = s.id;
      taken := exists (select 1 from public.event_workspaces x where x.series_id = s.id);
      if owner is not null and f.id is null and again then
        select * into f from public.event_formats x where x.id = owner;
        exit;
      end if;
      exit when owner is null and (not taken or again or f.id is not null);
      n := n + 1;
    end loop;
    if f.id is null and again then
      insert into public.event_formats (name, category_id, type, helpers_needed) values (base, e.category_id, e.type, e.helpers_needed) returning * into f;
    end if;
    if f.id is not null and f.drive_series_id is null then
      update public.event_formats set drive_series_id = s.id, active = true where id = f.id;
    end if;
  end if;

  perform set_config('mesa.system_update', 'on', true);
  perform set_config('mesa.series_chosen', 'on', true);
  if f.id is not null then
    -- The one of before that was to happen once is a run of it too.
    update public.events x set format_id = f.id
     where x.format_id is null and x.id <> event and exists (select 1 from public.event_workspaces y where y.event_id = x.id and y.series_id = s.id);
    if e.format_id is distinct from f.id then
      update public.events set format_id = f.id, category_id = coalesce(category_id, f.category_id) where id = event;
    end if;
  end if;
  perform set_config('mesa.series_chosen', 'off', true);
  perform set_config('mesa.system_update', 'off', true);
  -- (The series' new place may have reached the event already, series_on_place().)
  update public.event_workspaces x set
    series_id = s.id,
    candidate_id = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_id end,
    candidate_url = case when x.drive_problem in ('series', 'series_folder') then null else x.candidate_url end,
    drive_problem = case when x.drive_problem in ('series', 'series_folder') then null else x.drive_problem end
  where x.event_id = event;
  perform private.log('event_workspaces', event::text, 'update', event, e.cycle_id, jsonb_build_object('series', s.category || ' / ' || s.name, 'was', null, 'once', f.id is null));
  if private.event_ahead(e) and e.status in ('confirmed', 'understaffed') then
    perform private.enqueue_workspace_sync(event, '0');
  end if;
  return s.id;
end;
$$;
revoke all on function public.settle_event_series(uuid, text, text, boolean) from public, anon;
grant execute on function public.settle_event_series(uuid, text, text, boolean) to authenticated, service_role;
