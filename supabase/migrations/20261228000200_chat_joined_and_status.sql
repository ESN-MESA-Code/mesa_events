-- Whoever joins an event's team after its Chat space was made is welcomed there (2026-12-28).
--
-- The welcome message @-mentions the team once, when the space is created. Someone who took an
-- open slot, was placed by the Events team or was accepted for a big event later was added to the
-- space without a word. Now the job chat.joined mentions them – two minutes later, so that a
-- wrong click can be taken back unseen. A new role on the same event counts as well.

create or replace function private.chat_on_joined()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text := 'chat.joined:' || new.id || ':' || new.role;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active' and old.role = new.role) then
    return null;
  end if;
  if exists (select 1 from public.events e where e.id = new.event_id and e.chat_space_name is not null
             and e.status in ('confirmed', 'understaffed') and e.starts_at > now()) then
    perform private.enqueue_job('chat.joined', jsonb_build_object('event_id', new.event_id, 'assignment_id', new.id), key, new.event_id, true);
    update public.jobs set run_after = now() + interval '2 minutes' where idempotency_key = key and status = 'pending';
  end if;
  return null;
end;
$$;
revoke all on function private.chat_on_joined() from public, anon, authenticated;

create trigger chat_on_joined
  after insert or update of status, role on public.assignments
  for each row execute function private.chat_on_joined();

-- The status card also says how the room request stands, and links the workspace in Drive.
create trigger chat_status_on_room after insert or update of status or delete on public.room_requests
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_workspace after insert or update of folder_url, drive_problem on public.event_workspaces
  for each row execute function private.chat_status_on_part();
