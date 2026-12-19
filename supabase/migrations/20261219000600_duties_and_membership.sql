-- ============================================================
-- MESA Events Platform – office hour and Stammtisch duties members take
-- themselves, and the newbies' way to membership (round 2026-12-19).
--
-- * HR plans the dates as before; members take an open OC or helper slot
--   themselves on the Volunteer page (take_duty / drop_duty), so HR no
--   longer hunts for people every time. HR can still assign anyone.
-- * A newbie is never the OC of an office hour or a Stammtisch – also not
--   when HR assigns them (the trigger below).
-- * Membership: in a semester a newbie helps at at least 5 ESN events and
--   does at least 1 office hour or Stammtisch duty (private.membership_rule).
--   member_activity() returns the counts and whether the rule is met.
-- * The office hour / Stammtisch how-to: a link HR sets (a Google Doc is
--   easiest to keep up to date), shown on every duty page.
-- ============================================================

-- What a newbie needs per semester to be enrolled as a member.
create or replace function private.membership_rule(out events integer, out duties integer)
language sql
immutable
set search_path = ''
as $$
  select 5, 1;
$$;
revoke all on function private.membership_rule() from public, anon, authenticated;

create or replace function private.is_newbie(profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p join public.role_members r on r.email = p.email
    where p.id = profile and r.role = 'newbie'
  );
$$;
revoke all on function private.is_newbie(uuid) from public, anon, authenticated;

-- ── Newbies are never OC of an office hour or a Stammtisch ─────────────────
create or replace function private.guard_internal_people()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.internal_kind;
begin
  select kind into k from public.internal_events where id = new.internal_event_id;
  if new.role in ('oc', 'helper') and k not in ('stammtisch', 'office_hour') then
    raise exception 'Only Stammtisch and office hours have an OC and helpers' using errcode = '22023';
  end if;
  if new.role = 'attendee' and k <> 'internal' then
    raise exception 'Members sign up to internal events only' using errcode = '22023';
  end if;
  if new.role = 'oc' and private.is_newbie(new.profile_id) then
    raise exception 'A newbie cannot be the OC of an office hour or a Stammtisch – they help' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- ── Members take and drop duties themselves ────────────────────────────────
create or replace function public.take_duty(internal_event uuid, duty text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.internal_events;
  helpers integer;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if duty not in ('oc', 'helper') then
    raise exception 'Unknown duty' using errcode = '22023';
  end if;
  select * into e from public.internal_events where id = internal_event for update;
  if e.id is null or e.kind not in ('office_hour', 'stammtisch') then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if e.status <> 'scheduled' or e.starts_at <= now() then
    raise exception 'This date is over or cancelled' using errcode = '22023';
  end if;
  if exists (select 1 from public.internal_event_people p where p.internal_event_id = e.id and p.profile_id = auth.uid()) then
    raise exception 'You are on this date already' using errcode = '22023';
  end if;
  if duty = 'oc' then
    if private.is_newbie(auth.uid()) then
      raise exception 'Newbies help at office hours and Stammtisch – the OC is a member' using errcode = '22023';
    end if;
    if exists (select 1 from public.internal_event_people p where p.internal_event_id = e.id and p.role = 'oc') then
      raise exception 'Someone is OC already – help instead' using errcode = '22023';
    end if;
  else
    select count(*) into helpers from public.internal_event_people p where p.internal_event_id = e.id and p.role = 'helper';
    if helpers >= greatest(e.helpers_needed, 1) then
      raise exception 'All helper slots are taken' using errcode = '22023';
    end if;
  end if;
  insert into public.internal_event_people (internal_event_id, profile_id, role) values (e.id, auth.uid(), duty);
end;
$$;
revoke all on function public.take_duty(uuid, text) from public, anon;
grant execute on function public.take_duty(uuid, text) to authenticated;

-- Up to 48 hours before; later only HR changes it (so a date is never left empty by surprise).
create or replace function public.drop_duty(internal_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.internal_events;
begin
  select * into e from public.internal_events where id = internal_event;
  if e.id is null or e.kind not in ('office_hour', 'stammtisch') then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if e.starts_at - interval '48 hours' < now() then
    raise exception 'Less than 48 hours to go – please ask HR to find someone else' using errcode = '22023';
  end if;
  delete from public.internal_event_people p
  where p.internal_event_id = e.id and p.profile_id = auth.uid() and p.role in ('oc', 'helper');
  if not found then
    raise exception 'You are not on this date' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.drop_duty(uuid) from public, anon;
grant execute on function public.drop_duty(uuid) to authenticated;

-- ── The how-to guide (a link HR keeps) ──────────────────────────────────────
create or replace function public.set_duty_guide(url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := nullif(trim(coalesce(url, '')), '');
begin
  if not public.is_internal_planner() then
    raise exception 'Only HR sets the guide' using errcode = '42501';
  end if;
  if clean is not null and (clean !~ '^https://[^\s]{3,}$' or length(clean) > 1000) then
    raise exception 'Paste a https:// link (e.g. the Google Doc)' using errcode = '22023';
  end if;
  insert into public.app_settings (key, value, updated_by) values ('duty_guide_url', to_jsonb(coalesce(clean, '')), public.auth_email())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.set_duty_guide(text) from public, anon;
grant execute on function public.set_duty_guide(text) to authenticated;

-- ── Activity per member with Stammtisch and the membership check ──────────
drop function if exists public.member_activity(text);
create function public.member_activity(semester text)
returns table (
  profile_id uuid, full_name text, email text,
  oc_count integer, helper_count integer, office_hour_count integer, stammtisch_count integer,
  talk_count integer, meeting_count integer, newbie boolean,
  membership_events integer, membership_duties integer, membership_met boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b record;
  rule record;
begin
  if not (public.is_internal_planner() or public.has_role('executive')) then
    raise exception 'HR, the Vice President and the executive board only' using errcode = '42501';
  end if;
  if semester !~ '^[0-9]{4}-[12]$' then
    raise exception 'Not a semester: %', semester using errcode = '22023';
  end if;
  select * into b from private.semester_bounds(semester);
  select * into rule from private.membership_rule();
  return query
  with ev as (
    select a.profile_id as id,
           (count(*) filter (where a.role = 'oc'))::integer as oc,
           (count(*) filter (where a.role = 'helper'))::integer as helper
    from public.assignments a
    join public.events e on e.id = a.event_id
    where a.status = 'active'
      and e.source = 'platform'
      and (e.status in ('confirmed', 'completed') or (e.status = 'understaffed' and e.understaffed_decision = 'run'))
      and e.starts_at < now()
      and (e.starts_at at time zone 'Europe/Berlin')::date between b.from_day and b.to_day
    group by a.profile_id
  ), duty as (
    select ip.profile_id as id,
           (count(*) filter (where ie.kind = 'office_hour'))::integer as oh,
           (count(*) filter (where ie.kind = 'stammtisch'))::integer as st
    from public.internal_event_people ip
    join public.internal_events ie on ie.id = ip.internal_event_id
    where ie.kind in ('office_hour', 'stammtisch') and ie.status = 'scheduled' and ip.role in ('oc', 'helper') and ie.starts_at < now()
      and (ie.starts_at at time zone 'Europe/Berlin')::date between b.from_day and b.to_day
    group by ip.profile_id
  ), att as (
    select ia.profile_id as id,
           (count(*) filter (where ie.kind = 'tuesday_talk'))::integer as talks,
           (count(*) filter (where ie.kind = 'internal'))::integer as meetings
    from public.internal_attendance ia
    join public.internal_events ie on ie.id = ia.internal_event_id
    where ia.removed_at is null and ie.status = 'scheduled'
      and (ie.starts_at at time zone 'Europe/Berlin')::date between b.from_day and b.to_day
    group by ia.profile_id
  )
  select p.id,
         coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)),
         p.email,
         coalesce(ev.oc, 0),
         coalesce(ev.helper, 0),
         coalesce(duty.oh, 0),
         coalesce(duty.st, 0),
         coalesce(att.talks, 0),
         coalesce(att.meetings, 0),
         exists (select 1 from public.role_members r where r.email = p.email and r.role = 'newbie'),
         (coalesce(ev.oc, 0) + coalesce(ev.helper, 0))::integer,
         (coalesce(duty.oh, 0) + coalesce(duty.st, 0))::integer,
         coalesce(ev.oc, 0) + coalesce(ev.helper, 0) >= rule.events and coalesce(duty.oh, 0) + coalesce(duty.st, 0) >= rule.duties
  from public.profiles p
  left join ev on ev.id = p.id
  left join duty on duty.id = p.id
  left join att on att.id = p.id;
end;
$$;
revoke all on function public.member_activity(text) from public, anon;
grant execute on function public.member_activity(text) to authenticated;

-- A member's own way to membership (Home and the Volunteer page).
create or replace function public.my_membership(semester text)
returns table (events integer, duties integer, events_needed integer, duties_needed integer, newbie boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b record;
  rule record;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if semester !~ '^[0-9]{4}-[12]$' then
    raise exception 'Not a semester: %', semester using errcode = '22023';
  end if;
  select * into b from private.semester_bounds(semester);
  select * into rule from private.membership_rule();
  return query select
    (select count(*)::integer from public.assignments a join public.events e on e.id = a.event_id
      where a.profile_id = auth.uid() and a.status = 'active' and e.source = 'platform'
        and (e.status in ('confirmed', 'completed') or (e.status = 'understaffed' and e.understaffed_decision = 'run'))
        and e.starts_at < now() and (e.starts_at at time zone 'Europe/Berlin')::date between b.from_day and b.to_day),
    (select count(*)::integer from public.internal_event_people ip join public.internal_events ie on ie.id = ip.internal_event_id
      where ip.profile_id = auth.uid() and ip.role in ('oc', 'helper') and ie.kind in ('office_hour', 'stammtisch')
        and ie.status = 'scheduled' and ie.starts_at < now() and (ie.starts_at at time zone 'Europe/Berlin')::date between b.from_day and b.to_day),
    rule.events, rule.duties, private.is_newbie(auth.uid());
end;
$$;
revoke all on function public.my_membership(text) from public, anon;
grant execute on function public.my_membership(text) to authenticated;
