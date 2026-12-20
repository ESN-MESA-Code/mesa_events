-- ============================================================
-- MESA Events Platform – the event report's participants come from the
-- attendance list (round 2026-12-20).
--
-- The OC no longer types international and local participants: they are the
-- signed-off list's headcount and its German nationality answers (local),
-- the same numbers the report form used to prefill. The OC cannot overwrite
-- them, and a list signed off again (another headcount) updates a report
-- already written. The report therefore needs a signed-off list. Organisers /
-- volunteers stay the OC's number (helpers beyond the roster count too).
-- ============================================================

create or replace function private.report_participants(event uuid, out headcount integer, out intl integer, out local integer)
language sql
stable
security definer
set search_path = ''
as $$
  select l.headcount,
         greatest(l.headcount - s.de, 0),
         least(s.de, l.headcount)
  from public.attendance_lists l
  cross join lateral (
    select coalesce(sum(st.total), 0)::integer as de from public.event_stats st
    where st.event_id = l.event_id and st.question = 'nationality' and st.answer = 'DE'
  ) s
  where l.event_id = report_participants.event;
$$;
revoke all on function private.report_participants(uuid) from public;

drop function public.save_event_report(uuid, integer, integer, integer, boolean, text, text, boolean, text);

create function public.save_event_report(event uuid, organizers integer, goals_reached boolean, went_well text,
                                         could_be_better text default '', access_needs boolean default false, access_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  p record;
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
  insert into public.event_reports as r (event_id, intl_participants, local_participants, organizers, goals_reached, went_well,
                                          could_be_better, access_needs, access_note, created_by, updated_by)
  values (event, p.intl, p.local, organizers, coalesce(goals_reached, true), trim(went_well),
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
revoke all on function public.save_event_report(uuid, integer, boolean, text, text, boolean, text) from public, anon;
grant execute on function public.save_event_report(uuid, integer, boolean, text, text, boolean, text) to authenticated;

-- A list signed off again: the report follows.
create or replace function private.report_follows_list()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  select * into p from private.report_participants(new.event_id);
  if p.headcount is not null then
    update public.event_reports r set intl_participants = p.intl, local_participants = p.local
    where r.event_id = new.event_id and (r.intl_participants, r.local_participants) is distinct from (p.intl, p.local);
  end if;
  return new;
end;
$$;
create trigger report_follows_list after update of headcount on public.attendance_lists
  for each row when (new.headcount is distinct from old.headcount) execute function private.report_follows_list();
