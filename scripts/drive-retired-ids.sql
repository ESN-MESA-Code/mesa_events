-- Folders in Drive that were joined with another one before the release: does the app still know one of them?
-- Put their ids between the quotes, as a JSON list, and how many there are (docs/DEPLOY.md, "What is still open").
-- Reads only. With another number of different ids than expected it ends with an error, so an empty list finds nothing.
-- Every row is an event that would go on with a folder nobody uses any more. It must say "none".
with retired as (select distinct trim(jsonb_array_elements_text('[]'::jsonb)) as id),
expected as (select 23 as n),
known as (
  select 'workspace' as what, event_id::text as whose, unnest(array[folder_id, candidate_id, reserved_id, parent_id, photos_folder_id]) as id from public.event_workspaces
  union all select 'photo folder', event_id::text, unnest(array[folder_id, candidate_id, reserved_id, parent_id]) from public.event_photo_folders
  union all select 'semester folder', path, unnest(array[folder_id, reserved_id]) from public.drive_containers
  union all select 'series', category || ' / ' || name, folder_choice from public.drive_series
  union all select 'copies', event_id::text, unnest(array[folder_id, target_id]) from public.drive_copies
  union all select 'link in a workspace', w.event_id::text, r.id from public.event_workspaces w join retired r on position(r.id in w.files::text || coalesce(w.folder_url, '') || coalesce(w.candidate_url, '')) > 0
  union all select 'link of a photo folder', f.event_id::text, r.id from public.event_photo_folders f join retired r on position(r.id in coalesce(f.folder_url, '') || coalesce(f.candidate_url, '')) > 0
),
found as (select distinct k.what, k.whose, k.id from known k join retired r on r.id = k.id)
select (select case when count(*) = (select n from expected) and count(*) filter (where id is null or id !~ '^[A-Za-z0-9_-]{20,}$') = 0 then count(*)
               else ('STOP: ' || count(*) || ' different ids filled in' || case when bool_or(id is null) then ' and an empty (null) entry' else '' end || ', expected ' || (select n from expected) || ', each at least 20 letters')::bigint end from retired) as ids_checked, f.what, f.whose, f.id from (select 1) one left join found f on true
order by f.what nulls first, f.whose;
