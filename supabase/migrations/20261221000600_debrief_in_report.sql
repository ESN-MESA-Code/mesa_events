-- ============================================================
-- MESA Events Platform – the debrief is part of the event report (2026-12-21)
--
-- The Playbook's debrief (run it again? what went well, what went wrong, do
-- this next time, team size, contacts, money) asked the OC much the same as
-- the hand-in's event report (goal reached, what went well, what could be
-- better), on another tab and at another time. Now there is one form, the
-- last step of the hand-in: "Report & debrief".
--
-- * event_reports takes the debrief's columns; "what went wrong" is its
--   could_be_better (now up to 2000 characters, as the debrief's was).
--   went_well stays the public outcome for ESN Activities (1000).
-- * event_playbooks keeps what is planned before the event: the prep list
--   and the materials (and where they were taken over from).
-- * public.event_debriefs(events) – the lessons of earlier runs for the
--   next team: whoever reads an event reads its debrief (as the playbook
--   before); the report's counts and accessibility note stay with the teams
--   and the event's own staff (RLS on event_reports).
-- * save_event_report(): the debrief's fields; for an internal event (members
--   only) its planners write it too, as the Events team does for any event.
-- ============================================================

alter table public.event_reports
  add column verdict text constraint event_reports_verdict_check check (verdict in ('again', 'changes', 'not_again')),
  add column recommendations text not null default '' constraint event_reports_recommendations_check check (length(recommendations) <= 2000),
  add column helpers_recommended smallint constraint event_reports_helpers_check check (helpers_recommended between 0 and 50),
  add column contacts text not null default '' constraint event_reports_contacts_check check (length(contacts) <= 1000),
  add column money_note text not null default '' constraint event_reports_money_check check (length(money_note) <= 1000);
alter table public.event_reports drop constraint event_reports_better_check;
alter table public.event_reports add constraint event_reports_better_check check (length(could_be_better) <= 2000);

-- The debriefs written so far go into their event's report. A debrief
-- without a report cannot (the report needs the signed-off attendance list):
-- stop rather than lose it – write the report, then migrate.
do $$
declare
  orphans integer;
begin
  select count(*) into orphans
  from public.event_playbooks p
  where (p.verdict is not null or p.went_well <> '' or p.went_wrong <> '' or p.recommendations <> ''
         or p.helpers_recommended is not null or p.contacts <> '' or p.money_note <> '')
    and not exists (select 1 from public.event_reports r where r.event_id = p.event_id);
  if orphans > 0 then
    raise exception '% playbook debrief(s) have no event report to move into – write those reports first', orphans;
  end if;

  update public.event_reports r set
    verdict = p.verdict,
    -- The debrief's "went well" was the team's own; the report's is public. The team's goes with the tips.
    recommendations = left(concat_ws(e'\n\n',
      nullif(p.recommendations, ''),
      case when p.went_well <> '' and p.went_well <> r.went_well then 'Also went well: ' || p.went_well end), 2000),
    could_be_better = left(case
      when p.went_wrong = '' or p.went_wrong = r.could_be_better then r.could_be_better
      when r.could_be_better = '' then p.went_wrong
      else r.could_be_better || e'\n\n' || p.went_wrong end, 2000),
    helpers_recommended = p.helpers_recommended,
    contacts = p.contacts,
    money_note = p.money_note
  from public.event_playbooks p
  where p.event_id = r.event_id;
end;
$$;

drop function public.save_event_playbook(uuid, text, text, text, text, jsonb, jsonb, integer, text, text, uuid);
alter table public.event_playbooks
  drop column verdict, drop column went_well, drop column went_wrong, drop column recommendations,
  drop column helpers_recommended, drop column contacts, drop column money_note;

-- The lists in one go (the Playbook tab saves them as one form; ticks too).
create function public.save_event_playbook(event uuid, materials jsonb default '[]', prep jsonb default '[]', copied_from uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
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
  insert into public.event_playbooks as p (event_id, materials, prep, copied_from, created_by, updated_by)
  values (event, private.playbook_materials(materials), private.playbook_prep(prep), copied_from, public.auth_email(), public.auth_email())
  on conflict (event_id) do update set
    materials = excluded.materials, prep = excluded.prep,
    copied_from = coalesce(excluded.copied_from, p.copied_from), updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.save_event_playbook(uuid, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.save_event_playbook(uuid, jsonb, jsonb, uuid) to authenticated;

-- The report and the debrief in one go (the hand-in's last step).
drop function public.save_event_report(uuid, boolean, text, text, boolean, text);
create function public.save_event_report(
  event uuid, goals_reached boolean, went_well text, could_be_better text default '',
  access_needs boolean default false, access_note text default '',
  verdict text default null, recommendations text default '', helpers_recommended integer default null,
  contacts text default '', money_note text default ''
)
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
  if not (public.is_event_oc(event) or private.plans_event(e)) then
    raise exception 'Only the event''s OC (or its planners) writes the report' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') or e.starts_at > now() then
    raise exception 'The report is written after the event has started' using errcode = '22023';
  end if;
  if coalesce(trim(went_well), '') = '' then
    raise exception 'Tell us in 1–2 sentences what went well.' using errcode = '22023';
  end if;
  if nullif(verdict, '') is not null and verdict not in ('again', 'changes', 'not_again') then
    raise exception 'Unknown answer to "Would you run it again?"' using errcode = '22023';
  end if;
  select * into p from private.report_participants(event);
  if p.headcount is null then
    raise exception 'Sign off the attendance list first – the participants come from it' using errcode = '22023';
  end if;
  select count(*) into team from public.assignments a where a.event_id = event and a.status = 'active';
  insert into public.event_reports as r (event_id, intl_participants, local_participants, organizers, goals_reached, went_well,
                                          could_be_better, access_needs, access_note, verdict, recommendations,
                                          helpers_recommended, contacts, money_note, created_by, updated_by)
  values (event, p.intl, p.local, team, coalesce(goals_reached, true), trim(went_well),
          trim(coalesce(could_be_better, '')), coalesce(access_needs, false),
          case when coalesce(access_needs, false) then trim(coalesce(access_note, '')) else '' end,
          nullif(verdict, ''), trim(coalesce(recommendations, '')), helpers_recommended,
          trim(coalesce(contacts, '')), trim(coalesce(money_note, '')),
          public.auth_email(), public.auth_email())
  on conflict (event_id) do update set
    intl_participants = excluded.intl_participants, local_participants = excluded.local_participants,
    organizers = excluded.organizers, goals_reached = excluded.goals_reached, went_well = excluded.went_well,
    could_be_better = excluded.could_be_better, access_needs = excluded.access_needs, access_note = excluded.access_note,
    verdict = excluded.verdict, recommendations = excluded.recommendations, helpers_recommended = excluded.helpers_recommended,
    contacts = excluded.contacts, money_note = excluded.money_note,
    updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.save_event_report(uuid, boolean, text, text, boolean, text, text, text, integer, text, text) from public, anon;
grant execute on function public.save_event_report(uuid, boolean, text, text, boolean, text, text, text, integer, text, text) to authenticated;

-- The lessons of runs, for the next team: what the playbook showed before.
create function public.event_debriefs(events uuid[])
returns table (
  event_id uuid, goals_reached boolean, went_well text, could_be_better text, verdict text, recommendations text,
  helpers_recommended smallint, contacts text, money_note text, updated_at timestamptz, updated_by text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id, r.goals_reached, r.went_well, r.could_be_better, r.verdict, r.recommendations,
         r.helpers_recommended, r.contacts, r.money_note, r.updated_at, r.updated_by
  from public.event_reports r
  where r.event_id = any(events) and public.can_read_event(r.event_id);
$$;
revoke all on function public.event_debriefs(uuid[]) from public, anon;
grant execute on function public.event_debriefs(uuid[]) to authenticated;

-- The workspace's info Doc shows the debrief: a report written or changed exports it again.
create trigger workspace_on_report after insert or update on public.event_reports for each row execute function private.workspace_on_playbook();
