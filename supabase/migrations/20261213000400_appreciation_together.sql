-- ============================================================
-- MESA Events Platform – contributions and attendance numbers
-- (2026-12-13, M3/M4 data layer: Semester Quilt, Constellation, Wrapped)
--
-- * event_contribution: one row per (event, member, role) from the active
--   OC / helper assignments of ESN events (`events`, source 'platform')
--   that run: confirmed, under-staffed, completed – not drafts, scheduled
--   (roster not confirmed), dropped or cancelled ones. Internal events and
--   office hours are not part of it (decision 2026-12-13). Kept the
--   leaderboard's data: nothing is dropped.
-- * event_attendance_stats / semester_attendance_stats: totals only
--   (check-ins, keys, returning keys, country totals). No names, no keys,
--   no rows per person ever leave these.
-- * These three views are for the functions below and the public views
--   (security_invoker, no grants to anon / authenticated).
-- * together_data(semester) and wrapped_me(semester): what members see,
--   with every visibility setting applied per request (a hidden member is
--   an unnamed dot: no id, no name).
--
-- down: supabase/rollback/20261213_appreciation.down.sql (all six, newest first)
-- ============================================================

-- ── Events that took place ──────────────────────────────────────────────────
create or replace function private.event_took_place(e public.events)
returns boolean
language sql
stable
set search_path = ''
as $$
  select e.source = 'platform' and e.status in ('confirmed', 'understaffed', 'completed') and e.starts_at <= now();
$$;
revoke all on function private.event_took_place(public.events) from public, anon, authenticated;

-- ── Contributions ───────────────────────────────────────────────────────────
create view public.event_contribution with (security_invoker = true) as
select a.event_id,
       a.profile_id,
       a.role,
       e.starts_at,
       coalesce(c.family, 'social') as family,
       c.name as category,
       e.category_id,
       public.semester_of(e.starts_at) as semester,
       public.semester_week(public.semester_of(e.starts_at), (e.starts_at at time zone 'Europe/Berlin')::date) as week
from public.assignments a
join public.events e on e.id = a.event_id
left join public.event_categories c on c.id = e.category_id
where a.status = 'active'
  and e.source = 'platform'
  and e.status in ('confirmed', 'understaffed', 'completed');
comment on view public.event_contribution is 'Who organised (oc) or helped (helper) at which ESN event: the Quilt, Constellation and Wrapped read only this. Internal use (no grants to anon/authenticated).';

-- ── Attendance totals ───────────────────────────────────────────────────────
create view public.event_attendance_stats with (security_invoker = true) as
select l.event_id,
       (select count(*) from public.participants p where p.event_id = l.event_id)::integer as checkins,
       (select count(distinct p.attendee_key) from public.participants p where p.event_id = l.event_id)::integer as keyed_attendees,
       (select count(distinct p.attendee_key) from public.participants p
        where p.event_id = l.event_id and p.attendee_key is not null
          and exists (select 1 from public.participants q where q.attendee_key = p.attendee_key and q.event_id <> p.event_id))::integer as returning_attendees,
       coalesce((select jsonb_object_agg(s.answer, s.total order by s.answer) from public.event_stats s
                 where s.event_id = l.event_id and s.question = 'nationality' and s.answer ~ '^[A-Z]{2}$' and s.total > 0), '{}'::jsonb) as countries
from public.attendance_lists l;
comment on view public.event_attendance_stats is 'Per-event attendance totals: check-ins, distinct browser keys, keys seen at other events too, country totals {code: n}. Internal use.';

create view public.semester_attendance_stats with (security_invoker = true) as
with ev as (
  select e.id, public.semester_of(e.starts_at) as semester
  from public.events e
  where e.source = 'platform' and e.status in ('confirmed', 'understaffed', 'completed') and e.starts_at <= now()
),
people as (
  select ev.semester,
         count(*)::integer as checkins,
         (count(distinct p.attendee_key) + count(*) filter (where p.attendee_key is null))::integer as attendees_approx,
         (select count(*) from (
            select q.attendee_key from public.participants q join ev e2 on e2.id = q.event_id
            where e2.semester = ev.semester and q.attendee_key is not null
            group by q.attendee_key having count(distinct q.event_id) > 1) r)::integer as returning_attendees
  from public.participants p join ev on ev.id = p.event_id
  group by ev.semester
),
countries as (
  select ev.semester, s.answer as code, sum(s.total)::integer as total
  from public.event_stats s join ev on ev.id = s.event_id
  where s.question = 'nationality' and s.answer ~ '^[A-Z]{2}$' and s.total > 0
  group by ev.semester, s.answer
)
select people.semester,
       people.checkins,
       people.attendees_approx,
       people.returning_attendees,
       (select count(*) from countries c where c.semester = people.semester)::integer as country_count,
       coalesce((select jsonb_object_agg(c.code, c.total order by c.code) from countries c where c.semester = people.semester), '{}'::jsonb) as countries
from people;
comment on view public.semester_attendance_stats is 'Per-semester attendance totals: check-ins, about how many different people (distinct keys + check-ins without a key), returning keys, country totals {code: n}. Internal use.';

revoke all on public.event_contribution, public.event_attendance_stats, public.semester_attendance_stats from anon, authenticated;
grant select on public.event_contribution, public.event_attendance_stats, public.semester_attendance_stats to service_role;

-- [{code, total}], largest first; countries with fewer than `min_total`
-- people are one {"code": "other", "total": n, "countries": k} entry.
create or replace function private.country_totals(countries jsonb, min_total integer default 3)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.obj order by x.other, x.total desc, x.code), '[]'::jsonb)
  from (
    select false as other, c.key as code, c.value::integer as total, jsonb_build_object('code', c.key, 'total', c.value::integer) as obj
    from jsonb_each_text(coalesce(countries, '{}'::jsonb)) c where c.value::integer >= min_total
    union all
    select true, 'other', sum(c.value::integer)::integer,
           jsonb_build_object('code', 'other', 'total', sum(c.value::integer)::integer, 'countries', count(*))
    from jsonb_each_text(coalesce(countries, '{}'::jsonb)) c where c.value::integer < min_total
    having count(*) > 0
  ) x;
$$;
revoke all on function private.country_totals(jsonb, integer) from public, anon, authenticated;

-- ── Names per audience ──────────────────────────────────────────────────────
-- 'members': everyone but "Not at all"; 'public': only "Public" (and only
-- after the member saw the visibility step, private.public_name_ok()).
create or replace function private.named_for(level public.visibility_level, onboarded timestamptz, audience text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case audience when 'members' then level <> 'hidden' else private.public_name_ok(level, onboarded) end;
$$;
revoke all on function private.named_for(public.visibility_level, timestamptz, text) from public, anon, authenticated;

-- An event's OC and helpers for the visuals, OC first, named before unnamed
-- (never sorted by anything about a person but their role and name):
-- [{role, id, name, star_id, star_name}]
-- * id / name follow the Quilt setting (unnamed: both null; ids and full
--   names only for the 'members' audience in the app, first names on
--   screens and in public);
-- * star_id / star_name follow the Constellation setting (hidden: no star;
--   'members' level in public: a star without a name; star ids are opaque
--   on screens and in public).
create or replace function private.contributors(event uuid, audience text, screen boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.obj order by x.role_ord, x.unnamed, x.sort_name), '[]'::jsonb)
  from (
    select case when c.role = 'oc' then 0 else 1 end as role_ord,
           not q.named as unnamed,
           case when q.named then q.shown end as sort_name,
           jsonb_build_object(
             'role', c.role,
             'id', case when q.named and audience = 'members' and not screen then p.id end,
             'name', case when q.named then q.shown end,
             'star_id', case when p.visibility_constellation <> 'hidden' then
                          case when audience = 'members' and not screen then p.id::text else left(md5(p.id::text || ':star'), 12) end end,
             'star_name', case when p.visibility_constellation <> 'hidden' and private.named_for(p.visibility_constellation, p.onboarding_completed_at, audience) then q.shown end
           ) as obj
    from public.event_contribution c
    join public.profiles p on p.id = c.profile_id
    cross join lateral (
      select private.named_for(p.visibility_quilt, p.onboarding_completed_at, audience) as named,
             case when audience = 'members' and not screen then coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1))
                  else private.first_name(p.full_name, p.email) end as shown
    ) q
    where c.event_id = event
  ) x;
$$;
revoke all on function private.contributors(uuid, text, boolean) from public, anon, authenticated;

-- ── The Quilt and the Constellation for members ─────────────────────────────
-- One semester (default: the current one): its weeks, organisation-wide
-- totals and every event that took place, by date, with its contributors
-- (visibility applied for members: hidden members are unnamed dots),
-- check-ins, countries and its most-reacted public note.
create or replace function public.together_data(semester text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sem text := coalesce(semester, public.semester_of(now()));
  b record;
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if sem !~ '^[0-9]{4}-[12]$' then
    raise exception 'Not a semester: %', sem using errcode = '22023';
  end if;
  select * into b from public.semester_bounds(sem);
  return jsonb_build_object(
    'semester', jsonb_build_object(
      'id', sem, 'label', public.semester_label(sem), 'starts_on', b.starts_on, 'ends_on', b.ends_on,
      'weeks', public.semester_weeks(sem),
      'current_week', case when today between b.starts_on and b.ends_on then public.semester_week(sem, today) end
    ),
    'totals', jsonb_build_object(
      'events', (select count(*) from public.events e where private.event_took_place(e) and public.semester_of(e.starts_at) = sem),
      'people', (select count(distinct c.profile_id) from public.event_contribution c where c.semester = sem and c.starts_at <= now()),
      'checkins', coalesce((select s.checkins from public.semester_attendance_stats s where s.semester = sem), 0),
      'attendees_approx', coalesce((select s.attendees_approx from public.semester_attendance_stats s where s.semester = sem), 0),
      'countries', coalesce((select s.country_count from public.semester_attendance_stats s where s.semester = sem), 0)
    ),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'title', e.title,
        'slug', e.slug,
        'starts_at', e.starts_at,
        'week', public.semester_week(sem, (e.starts_at at time zone 'Europe/Berlin')::date),
        'family', coalesce(cat.family, 'social'),
        'category', cat.name,
        'checkins', coalesce(st.checkins, 0),
        'countries', (select count(*) from jsonb_object_keys(coalesce(st.countries, '{}'::jsonb))),
        'contributors', private.contributors(e.id, 'members'),
        'top_note', (
          select jsonb_build_object('id', n.id, 'body', n.body,
                   'author_label', case when n.is_anonymous then 'Anonymous'
                                        when n.source = 'participant' then coalesce(n.author_display_name, 'A participant')
                                        when n.author_member_id is null then 'A former member'
                                        else (select private.first_name(a.full_name, a.email) from public.profiles a where a.id = n.author_member_id) end,
                   'recipient_label', case when n.recipient_team is not null then public.sugar_team_label(n.recipient_team)
                                           else (select private.first_name(r.full_name, r.email) from public.profiles r where r.id = n.recipient_member_id) end,
                   'reactions', (select count(*) from public.sugar_reactions x where x.note_id = n.id))
          from public.sugar_notes n
          where n.event_id = e.id and n.visibility = 'public' and n.status = 'visible'
          order by (select count(*) from public.sugar_reactions x where x.note_id = n.id) desc, n.created_at desc
          limit 1)
      ) order by e.starts_at, e.id)
      from public.events e
      left join public.event_categories cat on cat.id = e.category_id
      left join public.event_attendance_stats st on st.event_id = e.id
      where private.event_took_place(e) and public.semester_of(e.starts_at) = sem
    ), '[]'::jsonb)
  );
end;
$$;

-- ── Semester Wrapped ────────────────────────────────────────────────────────
-- The signed-in member's own semester (personal counts are fine here: only
-- they see it). Opens in the semester's last 2 weeks; earlier semesters
-- stay available (the archive). Before that: {available: false, opens_on}.
create or replace function public.wrapped_me(semester text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sem text := coalesce(semester, public.semester_of(now()));
  b record;
  opens date;
  me uuid := auth.uid();
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if sem !~ '^[0-9]{4}-[12]$' then
    raise exception 'Not a semester: %', sem using errcode = '22023';
  end if;
  select * into b from public.semester_bounds(sem);
  opens := b.ends_on - 13;
  if today < opens then
    return jsonb_build_object('available', false, 'opens_on', opens,
      'semester', jsonb_build_object('id', sem, 'label', public.semester_label(sem), 'starts_on', b.starts_on, 'ends_on', b.ends_on));
  end if;
  return jsonb_build_object(
    'available', true,
    'opens_on', opens,
    'semester', jsonb_build_object('id', sem, 'label', public.semester_label(sem), 'starts_on', b.starts_on, 'ends_on', b.ends_on),
    'name', (select coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)) from public.profiles p where p.id = me),
    'first_name', (select private.first_name(p.full_name, p.email) from public.profiles p where p.id = me),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'family', c.family,
                                          'category', c.category, 'role', c.role, 'week', c.week) order by e.starts_at)
      from public.event_contribution c join public.events e on e.id = c.event_id
      where c.profile_id = me and c.semester = sem and c.starts_at <= now()), '[]'::jsonb),
    'events_count', (select count(*) from public.event_contribution c where c.profile_id = me and c.semester = sem and c.starts_at <= now()),
    'oc_count', (select count(*) from public.event_contribution c where c.profile_id = me and c.semester = sem and c.starts_at <= now() and c.role = 'oc'),
    'helper_count', (select count(*) from public.event_contribution c where c.profile_id = me and c.semester = sem and c.starts_at <= now() and c.role = 'helper'),
    'people_worked_with', (
      select count(distinct o.profile_id) from public.event_contribution c
      join public.event_contribution o on o.event_id = c.event_id and o.profile_id <> me
      where c.profile_id = me and c.semester = sem and c.starts_at <= now()),
    -- The member's first event as OC ever, if it was in this semester.
    'first_time_oc', (
      select jsonb_build_object('event_id', f.id, 'title', f.title, 'starts_at', f.starts_at)
      from (
        select e.id, e.title, e.starts_at, c.semester
        from public.event_contribution c join public.events e on e.id = c.event_id
        where c.profile_id = me and c.role = 'oc' and c.starts_at <= now()
        order by c.starts_at limit 1
      ) f
      where f.semester = sem
    ),
    'notes_received', (select count(*) from public.sugar_notes n where n.recipient_member_id = me and n.semester = sem and n.status = 'visible'),
    'notes_from_participants', (select count(*) from public.sugar_notes n where n.recipient_member_id = me and n.semester = sem and n.status = 'visible' and n.source = 'participant')
  );
end;
$$;

revoke all on function public.together_data(text) from public, anon;
revoke all on function public.wrapped_me(text) from public, anon;
grant execute on function public.together_data(text) to authenticated;
grant execute on function public.wrapped_me(text) to authenticated;
