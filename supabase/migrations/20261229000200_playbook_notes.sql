-- Notes in the Playbook (2026-12-29): one free text beside the lists, for what does not fit into a task or an item.
-- Every reader of the event reads it; the next run's team can take it over with the lists.
alter table public.event_playbooks
  add column notes text not null default '' constraint event_playbooks_notes_check check (length(notes) <= 2000);

-- What is not given (null) stays as it is: a tick does not write over a note somebody else just saved, nor a note the ticks.
drop function public.save_event_playbook(uuid, jsonb, jsonb, uuid);
create function public.save_event_playbook(event uuid, materials jsonb default null, prep jsonb default null, copied_from uuid default null, notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  clean constant text := trim(both E' \n\r\t' from save_event_playbook.notes);
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.is_event_staff(event) or private.plans_event(e)) then
    raise exception 'Only the event''s OC and helpers (or its planners) write its playbook' using errcode = '42501';
  end if;
  if e.status in ('dropped', 'draft') then
    raise exception 'This event is not planned' using errcode = '22023';
  end if;
  if copied_from is not null and not public.can_read_event(copied_from) then
    raise exception 'No such event to copy from' using errcode = '22023';
  end if;
  if length(clean) > 2000 then
    raise exception 'The notes are too long (2000 characters)' using errcode = '22023';
  end if;
  insert into public.event_playbooks as p (event_id, materials, prep, copied_from, notes, created_by, updated_by)
  values (event, private.playbook_materials(save_event_playbook.materials), private.playbook_prep(save_event_playbook.prep),
          save_event_playbook.copied_from, coalesce(clean, ''), public.auth_email(), public.auth_email())
  on conflict (event_id) do update set
    materials = case when save_event_playbook.materials is null then p.materials else excluded.materials end,
    prep = case when save_event_playbook.prep is null then p.prep else excluded.prep end,
    notes = case when clean is null then p.notes else excluded.notes end,
    copied_from = coalesce(excluded.copied_from, p.copied_from), updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.save_event_playbook(uuid, jsonb, jsonb, uuid, text) from public, anon;
grant execute on function public.save_event_playbook(uuid, jsonb, jsonb, uuid, text) to authenticated, service_role;
