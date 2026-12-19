-- ============================================================
-- MESA Events Platform – university rooms booked through HR
-- (round 2026-12-19).
--
-- An OC who marks the location as a university room asks HR for one or
-- more rooms: from when to when, for how many people, the size and what
-- the room needs. HR sees every request with its state, books the room
-- with the university and fills in the room and its address; the event's
-- location (and the description's venue line while the description is not
-- approved yet) follows. The OC follows the state on the event.
-- ============================================================

create table public.room_requests (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  people          integer not null constraint room_requests_people_check check (people between 1 and 2000),
  size            text not null default 'medium'
                  constraint room_requests_size_check check (size in ('small', 'medium', 'large', 'hall')),
  -- Projector, kitchen, tables in rows, accessible …
  requirements    text not null default '' constraint room_requests_requirements_check check (length(requirements) <= 2000),
  status          text not null default 'requested'
                  constraint room_requests_status_check check (status in ('requested', 'booked', 'declined', 'cancelled')),
  -- What HR fills in when it is booked.
  room            text not null default '' constraint room_requests_room_check check (length(room) <= 200),
  address_street  text not null default '' constraint room_requests_street_check check (length(address_street) <= 200),
  address_postal_code text not null default '' constraint room_requests_postal_check check (length(address_postal_code) <= 10),
  address_city    text not null default '' constraint room_requests_city_check check (length(address_city) <= 100),
  hr_note         text not null default '' constraint room_requests_note_check check (length(hr_note) <= 2000),
  requested_by    text default public.auth_email(),
  requested_at    timestamptz not null default now(),
  handled_by      text,
  handled_at      timestamptz,
  updated_at      timestamptz not null default now(),
  constraint room_requests_end_after_start check (ends_at > starts_at)
);

create index room_requests_event_idx on public.room_requests(event_id);
create index room_requests_open_idx on public.room_requests(starts_at) where status = 'requested';
create trigger room_requests_updated_at before update on public.room_requests for each row execute function public.set_updated_at();

alter table public.room_requests enable row level security;
create policy "Staff, positions and HR read room requests" on public.room_requests for select to authenticated
  using (public.is_team() or public.is_internal_planner() or public.is_event_staff(event_id));
revoke all on public.room_requests from anon;

create or replace function private.may_request_room(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_oc(event) or public.has_role('events') or public.has_role('board');
$$;
revoke all on function private.may_request_room(uuid) from public, anon, authenticated;

-- The OC asks for a room (or changes a request HR has not handled yet).
create or replace function public.request_room(
  event uuid, starts_at timestamptz, ends_at timestamptz, people integer, size text, requirements text, request uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  id uuid := request;
begin
  if not private.may_request_room(event) then
    raise exception 'Only the event''s OC or the Events team asks for a room' using errcode = '42501';
  end if;
  if request_room.ends_at <= request_room.starts_at then
    raise exception 'The end must be after the start' using errcode = '22023';
  end if;
  if request is null then
    insert into public.room_requests (event_id, starts_at, ends_at, people, size, requirements)
    values (event, request_room.starts_at, request_room.ends_at, request_room.people, request_room.size, left(coalesce(request_room.requirements, ''), 2000))
    returning room_requests.id into id;
    perform private.log('room_request', id::text, 'requested', event);
    perform private.enqueue_job('chat.room_request', jsonb_build_object('request_id', id, 'what', 'requested'), 'chat.room_request:requested:' || id, event);
  else
    update public.room_requests r
    set starts_at = request_room.starts_at, ends_at = request_room.ends_at, people = request_room.people,
        size = request_room.size, requirements = left(coalesce(request_room.requirements, ''), 2000)
    where r.id = request and r.event_id = event and r.status = 'requested';
    if not found then
      raise exception 'HR has handled this request already – cancel it and ask again' using errcode = '22023';
    end if;
  end if;
  return id;
end;
$$;
revoke all on function public.request_room(uuid, timestamptz, timestamptz, integer, text, text, uuid) from public, anon;
grant execute on function public.request_room(uuid, timestamptz, timestamptz, integer, text, text, uuid) to authenticated;

-- The OC no longer needs it (also a booked room: HR is told in Chat).
create or replace function public.cancel_room_request(request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.room_requests;
begin
  select * into r from public.room_requests where id = request for update;
  if r.id is null or not (private.may_request_room(r.event_id) or public.is_internal_planner()) then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if r.status = 'cancelled' then
    return;
  end if;
  update public.room_requests set status = 'cancelled', handled_at = coalesce(handled_at, now()) where id = request;
  perform private.log('room_request', request::text, 'cancelled', r.event_id);
  if r.status = 'booked' then
    perform private.enqueue_job('chat.room_request', jsonb_build_object('request_id', request, 'what', 'cancelled'), 'chat.room_request:cancelled:' || request, r.event_id);
  end if;
end;
$$;
revoke all on function public.cancel_room_request(uuid) from public, anon;
grant execute on function public.cancel_room_request(uuid) to authenticated;

-- HR books the room (or declines with a note). Booking writes the room as
-- the event's location and into a description that is not approved yet.
create or replace function public.handle_room_request(
  request uuid, decision text, room text default '', street text default '', postal_code text default '', city text default '', note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.room_requests;
  place text := trim(coalesce(room, ''));
  line text;
begin
  if not public.is_internal_planner() then
    raise exception 'Only HR books rooms' using errcode = '42501';
  end if;
  if decision not in ('booked', 'declined') then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
  select * into r from public.room_requests where id = request for update;
  if r.id is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if r.status = 'cancelled' then
    raise exception 'The OC cancelled this request' using errcode = '22023';
  end if;
  if decision = 'booked' and place = '' then
    raise exception 'Say which room it is' using errcode = '22023';
  end if;
  if decision = 'declined' and coalesce(trim(note), '') = '' then
    raise exception 'Tell the OC why (no room free, too late …)' using errcode = '22023';
  end if;
  update public.room_requests rr
  set status = decision,
      room = case when decision = 'booked' then left(place, 200) else rr.room end,
      address_street = case when decision = 'booked' then left(trim(coalesce(street, '')), 200) else rr.address_street end,
      address_postal_code = case when decision = 'booked' then left(trim(coalesce(postal_code, '')), 10) else rr.address_postal_code end,
      address_city = case when decision = 'booked' then left(trim(coalesce(city, '')), 100) else rr.address_city end,
      hr_note = left(trim(coalesce(note, '')), 2000),
      handled_by = public.auth_email(), handled_at = now()
  where rr.id = request;

  if decision = 'booked' then
    -- "LMU Main Building, A 014 (Geschwister-Scholl-Platz 1, 80539 München)" – as lib/address.ts formatVenue.
    line := case when trim(coalesce(street, '')) <> '' and trim(coalesce(postal_code, '')) <> ''
                 then place || ' (' || trim(street) || ', ' || trim(postal_code) || ' ' || trim(coalesce(city, '')) || ')'
                 else place end;
    update public.events e
    set location = left(place, 300),
        address_street = case when trim(coalesce(street, '')) ~ '[0-9]' and length(trim(street)) >= 3 then trim(street) else e.address_street end,
        address_postal_code = case when length(trim(coalesce(postal_code, ''))) between 3 and 10 then trim(postal_code) else e.address_postal_code end,
        address_city = case when trim(coalesce(city, '')) <> '' then trim(city) else e.address_city end
    where e.id = r.event_id;
    update public.descriptions d
    set fields = jsonb_set(d.fields, '{venue}', to_jsonb(left(line, 300))), version = d.version + 1, updated_by = public.auth_email()
    where d.event_id = r.event_id and d.status in ('draft', 'changes_requested', 'submitted');
  end if;
  perform private.log('room_request', request::text, decision, r.event_id, null, jsonb_build_object('room', place));
  perform private.enqueue_job('chat.room_request', jsonb_build_object('request_id', request, 'what', decision), 'chat.room_request:' || decision || ':' || request || ':' || extract(epoch from now())::bigint, r.event_id);
end;
$$;
revoke all on function public.handle_room_request(uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.handle_room_request(uuid, text, text, text, text, text, text) to authenticated;
