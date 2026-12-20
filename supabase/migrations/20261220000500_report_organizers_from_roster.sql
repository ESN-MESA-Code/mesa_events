-- ============================================================
-- MESA Events Platform – the event report's organisers come from the
-- roster (round 2026-12-20, later).
--
-- Organisers / volunteers is the number of the event's OC and helpers
-- (active assignments), counted when the report is saved and again when the
-- list is signed off anew – like the participants, never typed. The report
-- form then asks only what the OC knows: goals reached, what went well, what
-- could be better, accessibility.
-- ============================================================

drop function public.save_event_report(uuid, integer, boolean, text, text, boolean, text);

create function public.save_event_report(event uuid, goals_reached boolean, went_well text,
                                         could_be_better text default '', access_needs boolean default false, access_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  p record;
  team integer;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.is_event_oc(event) or public.has_role('events')) then
    raise exception 'Only the event''s OC (or the Events team) writes the report' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') or e.starts_at > now() then
    raise exception 'The report is written after the event has started' using errcode = '22023';
  end if;
  if coalesce(trim(went_well), '') = '' then
    raise exception 'Tell us in 1–2 sentences what went well.' using errcode = '22023';
  end if;
  select * into p from private.report_participants(event);
  if p.headcount is null then
    raise exception 'Sign off the attendance list first – the participants come from it' using errcode = '22023';
  end if;
  select count(*) into team from public.assignments a where a.event_id = event and a.status = 'active';
  insert into public.event_reports as r (event_id, intl_participants, local_participants, organizers, goals_reached, went_well,
                                          could_be_better, access_needs, access_note, created_by, updated_by)
  values (event, p.intl, p.local, team, coalesce(goals_reached, true), trim(went_well),
          trim(coalesce(could_be_better, '')), coalesce(access_needs, false),
          case when coalesce(access_needs, false) then trim(coalesce(access_note, '')) else '' end,
          public.auth_email(), public.auth_email())
  on conflict (event_id) do update set
    intl_participants = excluded.intl_participants, local_participants = excluded.local_participants,
    organizers = excluded.organizers, goals_reached = excluded.goals_reached, went_well = excluded.went_well,
    could_be_better = excluded.could_be_better, access_needs = excluded.access_needs, access_note = excluded.access_note,
    updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.save_event_report(uuid, boolean, text, text, boolean, text) from public, anon;
grant execute on function public.save_event_report(uuid, boolean, text, text, boolean, text) to authenticated;

-- A list signed off again: participants and organisers follow.
create or replace function private.report_follows_list()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
  team integer;
begin
  select * into p from private.report_participants(new.event_id);
  if p.headcount is not null then
    select count(*) into team from public.assignments a where a.event_id = new.event_id and a.status = 'active';
    update public.event_reports r set intl_participants = p.intl, local_participants = p.local, organizers = team
    where r.event_id = new.event_id and (r.intl_participants, r.local_participants, r.organizers) is distinct from (p.intl, p.local, team);
  end if;
  return new;
end;
$$;
