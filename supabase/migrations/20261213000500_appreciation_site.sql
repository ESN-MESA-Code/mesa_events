-- ============================================================
-- MESA Events Platform – the public data layer and show mode
-- (2026-12-13; docs/website/02-public-website-design.md, "Appreciation
-- content on the public site" and "Architecture")
--
-- * site_events, site_notes, site_semester_stats, site_quilt: views for
--   the public website (anon may select). Every visibility setting is
--   applied at the Public level, and notes / the Quilt / organiser names
--   are empty while the `appreciation` flag is off.
-- * Public events: ESN events of the platform (`events`, source
--   'platform') that are scheduled for real (confirmed, under-staffed,
--   completed – cancelled ones shown as cancelled), have a description
--   Comms approved, and are not hidden by the Events team
--   (events.public_hidden).
-- * Public notes: public, visible notes whose recipient's "My sugar notes
--   on screens" is Public (teams: always) and whose member author did not
--   choose "Not at all"; named authors not set to Public are "A member".
--   A participant's thank-you to several OCs is one note "→ OC", shown
--   only when every copy is visible and every OC allows it.
-- * show_data(audience, time_window): the show mode's data, for members
--   ('members': only "Not at all" applies) and open audiences ('public':
--   everything applies; anon may call it while the flag is on).
-- * No response contains an email, a last name, an attendee name or key,
--   an individual check-in, the author of an anonymous note, or a
--   private / pending / hidden / reported note.
--
-- down: supabase/rollback/20261213_appreciation.down.sql (all six, newest first)
-- ============================================================

-- ── Which events are public ─────────────────────────────────────────────────
create or replace function private.is_site_event(e public.events)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select e.source = 'platform'
     and not e.public_hidden
     and e.status in ('confirmed', 'understaffed', 'completed', 'cancelled')
     and exists (select 1 from public.descriptions d
                 where d.event_id = e.id and d.status in ('approved', 'published') and d.approved_text is not null);
$$;
revoke all on function private.is_site_event(public.events) from public, anon, authenticated;

-- ── Notes on screens and the public site ────────────────────────────────────
-- Public, visible notes since `from_ts` as `audience` ('members' |
-- 'public') may see them, one row per note (participant batches once),
-- newest first.
create or replace function private.screen_notes(audience text, from_ts timestamptz, max_length integer default 500)
returns table (id uuid, body text, drawing_svg text, drawing_alt text, author_label text, recipient_label text,
               source public.sugar_source, event_id uuid, created_at timestamptz, hearts integer, reactions integer)
language sql
stable
security definer
set search_path = ''
as $$
  with grp as (
    select coalesce(n.batch_id, n.id) as grp,
           bool_and(n.status = 'visible') as all_visible,
           bool_and(n.recipient_team is not null or coalesce((
             select private.named_for(r.visibility_screens, r.onboarding_completed_at, audience)
             from public.profiles r where r.id = n.recipient_member_id), false)) as recipients_ok,
           count(*) as recipients,
           (array_agg(n.id order by n.created_at, n.id))[1] as first_id,
           array_agg(n.id) as ids
    from public.sugar_notes n
    where n.visibility = 'public' and n.created_at >= from_ts
    group by coalesce(n.batch_id, n.id)
  )
  select n.id,
         n.body,
         n.drawing_svg,
         n.drawing_alt,
         case
           when n.is_anonymous then 'Anonymous'
           when n.source = 'participant' then coalesce(n.author_display_name, 'A participant')
           when a.id is null then 'A former member'
           when private.named_for(a.visibility_screens, a.onboarding_completed_at, audience) then private.first_name(a.full_name, a.email)
           else 'A member'
         end,
         case
           when g.recipients > 1 then 'OC'
           when n.recipient_team is not null then public.sugar_team_label(n.recipient_team)
           else (select private.first_name(r.full_name, r.email) from public.profiles r where r.id = n.recipient_member_id)
         end,
         n.source,
         n.event_id,
         n.created_at,
         (select count(*) from public.sugar_reactions x where x.note_id = any (g.ids) and x.kind = 'heart')::integer,
         (select count(*) from public.sugar_reactions x where x.note_id = any (g.ids))::integer
  from grp g
  join public.sugar_notes n on n.id = g.first_id
  left join public.profiles a on a.id = n.author_member_id
  where g.all_visible and g.recipients_ok
    and length(n.body) <= max_length
    -- "Not at all" on screens: notes from the member never show (anonymous ones neither).
    and (n.source <> 'member' or a.id is null or a.visibility_screens <> 'hidden')
  order by n.created_at desc, n.id desc;
$$;
revoke all on function private.screen_notes(text, timestamptz, integer) from public, anon, authenticated;

-- ── Rows of the public views ────────────────────────────────────────────────
create or replace function private.site_events_rows()
returns table (id uuid, slug text, title text, starts_at timestamptz, ends_at timestamptz, category text, family text,
               location text, meeting_point text, meeting_time time, price_cents integer, price_tba boolean, ticket_url text,
               cover_image_url text, description text, status text, organisers text[], updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.slug, e.title, e.starts_at, e.ends_at, c.name, coalesce(c.family, 'social'),
         e.location, e.meeting_point, e.meeting_time, e.price_cents, e.price_cents is null,
         case when e.status <> 'cancelled' then (
           select p.link from public.publication_posts p join public.publication_post_events pe on pe.post_id = p.id
           where pe.event_id = e.id and p.channel = 'pretix' and p.status = 'published' and p.link ~ '^https://[^\s"<>]+$'
           order by p.published_at desc nulls last limit 1) end,
         -- Event pictures live in private buckets only: nothing public yet.
         null::text,
         d.approved_text,
         case when e.status = 'cancelled' then 'cancelled'
              when coalesce(e.ends_at, e.starts_at) < now() then 'past'
              else 'upcoming' end,
         case when public.feature_enabled('appreciation') then coalesce((
           select array_agg(private.first_name(p.full_name, p.email) order by private.first_name(p.full_name, p.email))
           from public.assignments a join public.profiles p on p.id = a.profile_id
           where a.event_id = e.id and a.role = 'oc' and a.status = 'active'
             and private.public_name_ok(p.visibility_quilt, p.onboarding_completed_at)), '{}') else '{}' end,
         greatest(e.updated_at, coalesce(d.approved_at, e.updated_at))
  from public.events e
  join public.descriptions d on d.event_id = e.id
  left join public.event_categories c on c.id = e.category_id
  where private.is_site_event(e);
$$;

create or replace function private.site_notes_rows()
returns table (id uuid, text text, drawing_svg text, drawing_alt text, author_label text, recipient_label text,
               event_title text, event_slug text, created_at timestamptz, hearts integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.body, s.drawing_svg, s.drawing_alt, s.author_label, s.recipient_label,
         case when private.is_site_event(e) then e.title end,
         case when private.is_site_event(e) then e.slug end,
         s.created_at, s.hearts
  from private.screen_notes('public', '-infinity', 500) s
  left join public.events e on e.id = s.event_id
  where public.feature_enabled('appreciation');
$$;

create or replace function private.site_semester_stats_rows()
returns table (semester_id text, label text, starts_on date, ends_on date, events integer, volunteers integer, checkins integer,
               attendees_approx integer, countries integer, country_totals jsonb, notes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.sem, public.semester_label(s.sem), b.starts_on, b.ends_on,
         (select count(*) from public.events e where private.event_took_place(e) and public.semester_of(e.starts_at) = s.sem)::integer,
         (select count(distinct c.profile_id) from public.event_contribution c where c.semester = s.sem and c.starts_at <= now())::integer,
         coalesce(a.checkins, 0),
         coalesce(a.attendees_approx, 0),
         coalesce(a.country_count, 0),
         private.country_totals(a.countries, 3),
         case when public.feature_enabled('appreciation') then
           (select count(distinct coalesce(n.batch_id, n.id)) from public.sugar_notes n
            where n.semester = s.sem and n.visibility = 'public' and n.status = 'visible')::integer end
  from (
    select distinct public.semester_of(e.starts_at) as sem from public.events e where private.event_took_place(e)
    union
    select public.semester_of(now())
  ) s
  cross join lateral public.semester_bounds(s.sem) b
  left join public.semester_attendance_stats a on a.semester = s.sem;
$$;

-- [{role, name}] of an event for public surfaces (names only at Public).
create or replace function private.public_contributors(event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('role', c.value -> 'role', 'name', c.value -> 'name') order by c.ord), '[]'::jsonb)
  from jsonb_array_elements(private.contributors(event, 'public', true)) with ordinality as c (value, ord);
$$;
revoke all on function private.public_contributors(uuid) from public, anon, authenticated;

create or replace function private.site_quilt_rows()
returns table (semester_id text, event_id uuid, slug text, title text, starts_at timestamptz, week integer, family text,
               checkins integer, contributors jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select public.semester_of(e.starts_at), e.id, e.slug, e.title, e.starts_at,
         public.semester_week(public.semester_of(e.starts_at), (e.starts_at at time zone 'Europe/Berlin')::date),
         coalesce(c.family, 'social'),
         coalesce(st.checkins, 0),
         private.public_contributors(e.id)
  from public.events e
  left join public.event_categories c on c.id = e.category_id
  left join public.event_attendance_stats st on st.event_id = e.id
  where public.feature_enabled('appreciation') and private.event_took_place(e) and private.is_site_event(e);
$$;

-- ── The views ───────────────────────────────────────────────────────────────
-- Deliberately NOT security_invoker: anon has no right to the tables behind
-- them (RLS, revoked grants). Each view is owned by `appreciation_site`, a
-- role that can log in nowhere and may do nothing but execute these four
-- private row functions (security definer, which apply the visibility
-- settings and the flag). So the views expose exactly the columns below and
-- nothing else, whatever a visitor filters on.
-- Postgres checks EXECUTE on functions a view calls against the caller, not
-- the view's owner, so the readers get EXECUTE on the four row functions
-- too. They cannot name them (no USAGE on schema private), and a function
-- returns exactly what its view shows.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'appreciation_site') then
    create role appreciation_site nologin noinherit;
  end if;
end;
$$;
grant appreciation_site to current_user;
grant usage on schema private to appreciation_site;
grant usage, create on schema public to appreciation_site;
revoke all on function private.site_events_rows() from public, anon, authenticated;
revoke all on function private.site_notes_rows() from public, anon, authenticated;
revoke all on function private.site_semester_stats_rows() from public, anon, authenticated;
revoke all on function private.site_quilt_rows() from public, anon, authenticated;
grant execute on function private.site_events_rows() to appreciation_site, anon, authenticated, service_role;
grant execute on function private.site_notes_rows() to appreciation_site, anon, authenticated, service_role;
grant execute on function private.site_semester_stats_rows() to appreciation_site, anon, authenticated, service_role;
grant execute on function private.site_quilt_rows() to appreciation_site, anon, authenticated, service_role;

create view public.site_events with (security_invoker = false) as
  select * from private.site_events_rows() order by starts_at;
create view public.site_notes with (security_invoker = false) as
  select * from private.site_notes_rows() order by created_at desc, id desc;
create view public.site_semester_stats with (security_invoker = false) as
  select * from private.site_semester_stats_rows() order by starts_on desc;
create view public.site_quilt with (security_invoker = false) as
  select * from private.site_quilt_rows() order by starts_at, event_id;

comment on view public.site_events is 'Public website: ESN events with an approved description (not hidden by Events), cancelled ones as cancelled; organisers = OC first names at Public visibility (flag on).';
comment on view public.site_notes is 'Public website: public, visible sugar notes whose recipient allows screens at Public; author "Anonymous" / first name / "A member" / participant name. Empty while the appreciation flag is off.';
comment on view public.site_semester_stats is 'Public website: organisation-wide numbers per semester; countries under 3 people grouped as "other". notes is null while the appreciation flag is off.';
comment on view public.site_quilt is 'Public website: the Semester Quilt of public events; contributor names only at Public visibility. Empty while the appreciation flag is off.';

alter view public.site_events owner to appreciation_site;
alter view public.site_notes owner to appreciation_site;
alter view public.site_semester_stats owner to appreciation_site;
alter view public.site_quilt owner to appreciation_site;
revoke create on schema public from appreciation_site;

revoke all on public.site_events, public.site_notes, public.site_semester_stats, public.site_quilt from public;
grant select on public.site_events, public.site_notes, public.site_semester_stats, public.site_quilt to anon, authenticated, service_role;

-- ── Show mode ───────────────────────────────────────────────────────────────
-- Everything the projector loop needs, refreshed every few minutes:
-- audience 'members' (members only; "Not at all" applies) or 'public'
-- (anyone while the flag is on; every setting applies); time_window
-- 'two_weeks' | 'four_weeks' | 'semester' for numbers, notes and spotlight
-- (the Quilt and the Constellation always show the semester).
create or replace function public.show_data(audience text default 'public', time_window text default 'semester')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sem text := public.semester_of(now());
  b record;
  from_ts timestamptz;
  today date := (now() at time zone 'Europe/Berlin')::date;
  countries jsonb;
begin
  if audience not in ('members', 'public') or time_window not in ('two_weeks', 'four_weeks', 'semester') then
    raise exception 'Unknown show settings' using errcode = '22023';
  end if;
  if audience = 'members' and not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if audience = 'public' and not public.feature_enabled('appreciation') then
    raise exception 'Show mode is not available' using errcode = '42501';
  end if;
  select * into b from public.semester_bounds(sem);
  from_ts := case time_window
    when 'two_weeks' then now() - interval '14 days'
    when 'four_weeks' then now() - interval '28 days'
    else b.starts_on::timestamp at time zone 'Europe/Berlin' end;

  select coalesce(jsonb_object_agg(x.code, x.total), '{}'::jsonb) into countries
  from (
    select s.answer as code, sum(s.total)::integer as total
    from public.event_stats s join public.events e on e.id = s.event_id
    where private.event_took_place(e) and e.starts_at >= from_ts
      and s.question = 'nationality' and s.answer ~ '^[A-Z]{2}$' and s.total > 0
    group by s.answer
  ) x;

  return jsonb_build_object(
    'audience', audience,
    'time_window', time_window,
    'generated_at', now(),
    'semester', jsonb_build_object(
      'id', sem, 'label', public.semester_label(sem), 'starts_on', b.starts_on, 'ends_on', b.ends_on,
      'weeks', public.semester_weeks(sem), 'current_week', public.semester_week(sem, today)),
    'totals', jsonb_build_object(
      'events', (select count(*) from public.events e where private.event_took_place(e) and e.starts_at >= from_ts),
      'volunteers', (select count(distinct c.profile_id) from public.event_contribution c where c.starts_at >= from_ts and c.starts_at <= now()),
      'checkins', (select count(*) from public.participants p join public.events e on e.id = p.event_id where private.event_took_place(e) and e.starts_at >= from_ts),
      'attendees_approx', (select count(distinct p.attendee_key) + count(*) filter (where p.attendee_key is null)
                           from public.participants p join public.events e on e.id = p.event_id where private.event_took_place(e) and e.starts_at >= from_ts),
      'countries', (select count(*) from jsonb_object_keys(countries)),
      'notes', (select count(*) from private.screen_notes(audience, from_ts, 500))
    ),
    'country_totals', private.country_totals(countries, 3),
    'quilt', coalesce((
      select jsonb_agg(jsonb_build_object(
        'event_id', e.id, 'title', e.title, 'starts_at', e.starts_at,
        'week', public.semester_week(sem, (e.starts_at at time zone 'Europe/Berlin')::date),
        'family', coalesce(c.family, 'social'), 'category', c.name,
        'checkins', coalesce(st.checkins, 0),
        'contributors', private.contributors(e.id, audience, true)
      ) order by e.starts_at, e.id)
      from public.events e
      left join public.event_categories c on c.id = e.category_id
      left join public.event_attendance_stats st on st.event_id = e.id
      where private.event_took_place(e) and public.semester_of(e.starts_at) = sem
        and (audience = 'members' or private.is_site_event(e))
    ), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'body', s.body, 'drawing_svg', s.drawing_svg, 'drawing_alt', s.drawing_alt,
        'author_label', s.author_label, 'recipient_label', s.recipient_label, 'source', s.source,
        'event_title', case when audience = 'members' or private.is_site_event(e) then e.title end,
        'created_at', s.created_at, 'hearts', s.hearts, 'reactions', s.reactions
      ) order by s.score desc, s.created_at desc)
      from (
        select x.*, (x.reactions + 1) * exp(-extract(epoch from now() - x.created_at) / (14 * 86400.0)) as score
        from private.screen_notes(audience, from_ts, 280) x
        order by score desc, x.created_at desc
        limit 12
      ) s
      left join public.events e on e.id = s.event_id
    ), '[]'::jsonb),
    'spotlight', coalesce((
      select jsonb_agg(jsonb_build_object(
        'event_id', e.id, 'title', e.title, 'starts_at', e.starts_at,
        'family', coalesce(c.family, 'social'), 'category', c.name,
        'contributors', private.contributors(e.id, audience, true),
        'thank_you', (select jsonb_build_object('body', t.body, 'author_label', t.author_label)
                      from private.screen_notes(audience, from_ts, 280) t
                      where t.event_id = e.id and t.source = 'participant' limit 1)
      ) order by e.starts_at desc)
      from (
        select x.* from public.events x
        where private.event_took_place(x) and x.starts_at >= from_ts
          and (audience = 'members' or private.is_site_event(x))
        order by x.starts_at desc limit 2
      ) e
      left join public.event_categories c on c.id = e.category_id
    ), '[]'::jsonb),
    'upcoming', coalesce((
      select jsonb_agg(jsonb_build_object('title', u.title, 'slug', u.slug, 'starts_at', u.starts_at, 'family', u.family, 'category', u.category) order by u.starts_at)
      from (select * from private.site_events_rows() r where r.status = 'upcoming' and r.starts_at > now() order by r.starts_at limit 3) u
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.show_data(text, text) from public;
grant execute on function public.show_data(text, text) to anon, authenticated, service_role;
