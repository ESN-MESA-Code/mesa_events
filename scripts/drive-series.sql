-- The folders in Event Workspaces the app may use, each with its id, as somebody reviewed them (docs/DEPLOY.md,
-- "Series in Event Workspaces"): the six categories, and the series that have a folder. In batches: a later run names
-- only what is new (the categories may stay empty then), nothing before it is lost.
--   root       the id of the drive (DRIVE_WORKSPACES_FOLDER_ID)
--   categories {"Network Events": "<id>", "Internal Events": "<id>", …} – all six at once
--   list       [{"category": "Weekend Trips", "name": "Berlin", "folder_id": "<id>", "type": "Weekend Trip"}, …] and how many
--              there are; type is what its photo albums say in brackets, null or left out: as the app suggests
--   photos_root, photos  the photo drive's id and the places in it that exist: {"Public Events": "<id>",
--              "Public Events/2026 WiSe": "<id>", "Internal Events": "<id>", …}, whatever the folders are called.
--              "Network Events" is kept by hand and does not belong here. Both empty: nothing about photos.
--   apart      names on the list that are no series to choose, only a place in Drive (somebody's birthday)
--   joined     {"<id of a series in the app>": "Weekend Trips / Prague", …}: those that are the same as one on the list,
--              as a person said after reading scripts/drive-series-check.sql. One of the same name that is neither here
--              nor in "apart" ends it with an error: the same name can be another event.
-- Every other name becomes a new series in the app. No job is queued by this. The result: the events ahead that now
-- have a place without a folder yet; theirs is made with the event's next change, or by "Create it now".
-- All or nothing: an entry that is incomplete, there twice or contradicts what the app knows ends it with an error.
-- Run again with the same list it changes nothing. The filled-in file does not belong into the repository.
do $$
declare
  root constant text := '';
  categories constant jsonb := '{}';
  photos_root constant text := '';
  photos constant jsonb := '{}';
  list constant jsonb := '[]';
  expected constant int := 0;
  apart constant text[] := '{}';
  joined constant jsonb := '{}';
  doubt text;
  names constant text[] := array['Network Events', 'Internal Events', 'Weekend Trips', 'Hikes', 'Day Trips', 'Local Events'];
  s record;
  place uuid;
begin
  perform set_config('mesa.binding_load', 'on', true);
  if root !~ '^[A-Za-z0-9_-]{15,}$' then
    raise exception 'STOP: the id of the drive is missing';
  end if;
  if categories <> '{}' then
    if (select count(*) <> 6 or count(distinct value) <> 6 or bool_or(value is null or value !~ '^[A-Za-z0-9_-]{20,}$' or key <> all (names)) from jsonb_each_text(categories)) then
      raise exception 'STOP: the six categories, each with its own folder id';
    end if;
    if exists (select 1 from jsonb_each_text(categories) c join public.drive_containers d on d.root_id = root and d.path = c.key where coalesce(d.folder_id, d.reserved_id) <> c.value) then
      raise exception 'STOP: a category has another folder already';
    end if;
    insert into public.drive_containers (root_id, path, folder_id) select root, key, value from jsonb_each_text(categories) on conflict (root_id, path) do nothing;
  end if;
  if (select count(*) from public.drive_containers d where d.root_id = root and d.path = any (names) and d.folder_id is not null) <> 6 then
    raise exception 'STOP: the categories are not set up';
  end if;
  if photos <> '{}' then
    if photos_root !~ '^[A-Za-z0-9_-]{15,}$' or photos_root = root
       or (select count(distinct value) <> count(*) or bool_or(value is null or value !~ '^[A-Za-z0-9_-]{20,}$' or key !~ '^(Public|Internal) Events(/\d{4} (SoSe|WiSe))?$') from jsonb_each_text(photos)) then
      raise exception 'STOP: a place in the photo drive that is none, or without its own folder id';
    end if;
    if exists (select 1 from jsonb_each_text(photos) p join public.drive_containers d on d.root_id = photos_root and d.path = p.key where coalesce(d.folder_id, d.reserved_id) <> p.value) then
      raise exception 'STOP: a place in the photo drive has another folder already';
    end if;
    insert into public.drive_containers (root_id, path, folder_id) select photos_root, key, value from jsonb_each_text(photos) on conflict (root_id, path) do nothing;
    if exists (select 1 from jsonb_each_text(photos) p where not exists (select 1 from public.drive_containers d where d.root_id = photos_root and d.path = split_part(p.key, '/', 1) and d.folder_id is not null)) then
      raise exception 'STOP: a semester without its area';
    end if;
  end if;
  if expected < 0 or (expected = 0 and categories = '{}' and photos = '{}') or jsonb_array_length(list) <> expected then
    raise exception 'STOP: % series filled in, expected %', jsonb_array_length(list), expected;
  end if;
  for s in select x ->> 'category' as category, x ->> 'name' as name, x ->> 'folder_id' as folder, x ->> 'type' as type from jsonb_array_elements(list) x loop
    if s.category is null or s.name is null or s.folder is null or s.folder !~ '^[A-Za-z0-9_-]{20,}$' then
      raise exception 'STOP: an entry without category, name or folder id: %', s;
    end if;
    -- The app made or took a folder for it already: only the same one.
    if exists (select 1 from public.drive_series d join public.drive_containers c on c.root_id = root and c.path = 'series:' || d.id
               where d.category = s.category and lower(d.name) = lower(s.name) and coalesce(c.folder_id, c.reserved_id) <> s.folder) then
      raise exception 'STOP: the app uses another folder for % / %', s.category, s.name;
    end if;
    insert into public.drive_series as d (category, name, folder_choice) values (s.category, s.name, s.folder)
    on conflict (category, lower(name)) do update set folder_choice = excluded.folder_choice where d.folder_choice is null or d.folder_choice = excluded.folder_choice;
    if not found then
      raise exception 'STOP: % / % has another folder already', s.category, s.name;
    end if;
    select d.id into place from public.drive_series d where d.category = s.category and lower(d.name) = lower(s.name);
    if s.name <> all (apart) and not exists (select 1 from public.event_formats f where f.drive_series_id = place) then
      if (select count(*) from jsonb_each_text(joined) j where j.value = s.category || ' / ' || s.name) > 1 then
        raise exception 'STOP: % / % is joined with two series: merge them in the app first', s.category, s.name;
      end if;
      update public.event_formats f set drive_series_id = place, active = true, album_type = coalesce(f.album_type, s.type)
      from jsonb_each_text(joined) j where j.key = f.id::text and j.value = s.category || ' / ' || s.name and f.drive_series_id is null;
      if not found then
        select f.name || ' (' || f.id || ')' into doubt from public.event_formats f where lower(f.name) = lower(s.name);
        if doubt is not null then
          raise exception 'STOP: the app has a series "%" already: is it the same event? Then name it in joined', doubt;
        end if;
        insert into public.event_formats (name, type, drive_series_id, album_type)
        values (s.name, case s.category when 'Weekend Trips' then 'weekend_trip' when 'Hikes' then 'day_trip' when 'Day Trips' then 'day_trip' else 'standard' end::public.event_type, place, s.type);
      end if;
    end if;
  end loop;
  if (select count(distinct x ->> 'folder_id') from public.drive_series d join jsonb_array_elements(list) x on x ->> 'folder_id' = d.folder_choice) <> expected then
    raise exception 'STOP: a series is in the list twice';
  end if;
  select string_agg(j.key, ', ') into doubt from jsonb_each_text(joined) j
  where not exists (select 1 from public.event_formats f join public.drive_series d on d.id = f.drive_series_id where f.id::text = j.key and d.category || ' / ' || d.name = j.value);
  if doubt is not null then
    raise exception 'STOP: joined names a series or a place that is not there, or has another one: %', doubt;
  end if;
  perform set_config('mesa.binding_load', 'off', true);
end;
$$;

select e.id, e.title, e.starts_at, e.status, d.category || ' / ' || d.name as place
from public.event_workspaces w join public.events e on e.id = w.event_id join public.drive_series d on d.id = w.series_id
where w.folder_id is null and e.starts_at > now() and e.status not in ('cancelled', 'dropped') order by e.starts_at;
