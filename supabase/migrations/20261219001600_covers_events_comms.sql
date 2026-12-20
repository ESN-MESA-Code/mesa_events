-- ============================================================
-- MESA Events Platform – event covers: the Events and Comms teams only
-- (round 2026-12-19).
--
-- The cover is the event's picture on the public website, so it follows the
-- ESN visual identity; that is the Events team's job (and Comms', who make
-- the advertising pictures), not every event's OC. may_edit_event_cover()
-- drops the OC; the storage policies, set_event_cover() and the event page
-- all go through it. The policies are renamed to say so.
-- ============================================================

create or replace function public.may_edit_event_cover(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  folder text := split_part(coalesce(object_name, ''), '/', 1);
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not public.is_workspace_member() then
    return false;
  end if;
  return exists (select 1 from public.events e where e.id = folder::uuid)
     and (public.has_role('events') or public.has_role('comms'));
end;
$$;
revoke all on function public.may_edit_event_cover(text) from public, anon;
grant execute on function public.may_edit_event_cover(text) to authenticated;

drop policy if exists "Event covers: the OC, Events and Comms upload" on storage.objects;
drop policy if exists "Event covers: the OC, Events and Comms replace" on storage.objects;
drop policy if exists "Event covers: the OC, Events and Comms list" on storage.objects;
drop policy if exists "Event covers: the OC, Events and Comms remove" on storage.objects;
create policy "Event covers: Events and Comms upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
create policy "Event covers: Events and Comms replace"
  on storage.objects for update to authenticated
  using (bucket_id = 'event-covers' and public.may_edit_event_cover(name))
  with check (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
-- Reading goes through the public URL; the API's list/remove need select.
create policy "Event covers: Events and Comms list"
  on storage.objects for select to authenticated
  using (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
create policy "Event covers: Events and Comms remove"
  on storage.objects for delete to authenticated
  using (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
