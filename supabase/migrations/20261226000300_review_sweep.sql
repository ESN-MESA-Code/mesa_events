-- ============================================================
-- Final review before production (2026-12-26, docs/REVIEW-2026-12-26-final-sweep.md).
--
-- 1. An event that moves or is renamed takes its Chat space along, and the
--    team is told (job 'chat.event_changed'): the pinned status message is only
--    edited, which notifies nobody.
-- 2. Trips, specials and internal events have a description deadline of their
--    own and no planning cycle; their OCs were never reminded of it.
-- 3. The calendar (iCal link and Google Calendar) shows board meetings to
--    everyone who sees them in the app (public.sees_board_meetings()): the
--    Events, Comms and Finance teams were missing.
-- ============================================================

-- ── 1. Changes the team has to know ─────────────────────────────────────────

create or replace function private.chat_event_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text := 'chat.event_changed:' || new.id;
  was jsonb;
begin
  if new.chat_space_name is null or new.status not in ('confirmed', 'understaffed') or new.starts_at <= now() then
    return null;
  end if;
  if (new.title, new.starts_at, new.location, new.address_street, new.address_postal_code, new.address_city,
      new.meeting_point, new.meeting_street, new.meeting_postal_code, new.meeting_city, new.meeting_time)
     is not distinct from
     (old.title, old.starts_at, old.location, old.address_street, old.address_postal_code, old.address_city,
      old.meeting_point, old.meeting_street, old.meeting_postal_code, old.meeting_city, old.meeting_time) then
    return null;
  end if;
  -- Several changes in a row are one message: from how it was before the first of them.
  select j.payload -> 'was' into was from public.jobs j where j.idempotency_key = key and j.status in ('pending', 'failed');
  was := coalesce(was, jsonb_build_object(
    'starts_at', old.starts_at, 'location', old.location,
    'address_country', old.address_country, 'address_street', old.address_street, 'address_postal_code', old.address_postal_code, 'address_city', old.address_city,
    'meeting_point', old.meeting_point, 'meeting_country', old.meeting_country, 'meeting_street', old.meeting_street,
    'meeting_postal_code', old.meeting_postal_code, 'meeting_city', old.meeting_city, 'meeting_time', old.meeting_time));
  -- Two minutes: time to put an event dropped on the wrong day back.
  perform private.enqueue_job('chat.event_changed', jsonb_build_object('event_id', new.id, 'was', was), key, new.id, true, interval '2 minutes');
  return null;
end;
$$;
revoke all on function private.chat_event_changed() from public, anon, authenticated;

create trigger chat_event_changed
  after update of title, starts_at, location, address_street, address_postal_code, address_city,
    meeting_point, meeting_street, meeting_postal_code, meeting_city, meeting_time on public.events
  for each row execute function private.chat_event_changed();

-- ── 2. Reminders for events without a planning cycle ────────────────────────

do $$
declare
  def text := pg_get_functiondef('public.send_oc_reminders(timestamptz)'::regprocedure);
begin
  if position('where c.status = ''confirmed''' in def) = 0 then
    raise exception 'send_oc_reminders() looks different than expected';
  end if;
  execute replace(def, 'where c.status = ''confirmed''', 'where (e.cycle_id is null or c.status = ''confirmed'')');
end;
$$;

-- ── 3. Board meetings in the calendar ───────────────────────────────────────

do $$
declare
  def text := pg_get_functiondef('private.member_calendar_items(uuid, timestamptz)'::regprocedure);
begin
  if position('r.role in (''executive'', ''hr'', ''board'')' in def) = 0 then
    raise exception 'member_calendar_items() looks different than expected';
  end if;
  execute replace(def, 'r.role in (''executive'', ''hr'', ''board'')', 'r.role in (''executive'', ''events'', ''comms'', ''finance'', ''hr'', ''board'')');
end;
$$;
