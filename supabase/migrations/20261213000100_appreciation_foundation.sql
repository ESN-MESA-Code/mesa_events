-- ============================================================
-- MESA Events Platform – appreciation foundation (2026-12-13)
-- docs/appreciation/01-appreciation-features-spec.md, docs/DECISIONS.md
-- ("2026-12-13 – Appreciation foundation").
--
-- * Feature flag `appreciation` (app_settings, off by default) and
--   public.feature_enabled(key) that anon can call too (public surfaces).
-- * Semesters as everywhere in the app ("2026-1" = summer, April–September;
--   "2026-2" = winter, October–March, Berlin dates): public helpers for
--   their bounds, labels and 1-based weeks (Monday-based).
-- * Visibility per member and visual: profiles.visibility_quilt,
--   visibility_constellation, visibility_screens ('public' | 'members' |
--   'hidden', default 'public') and onboarding_completed_at; members change
--   only their own through set_my_visibility() / complete_onboarding().
--   Every view and RPC reads them live (nothing is cached in the DB).
-- * Category colour families: event_categories.family (party, trip,
--   culture, sport, social), mapped for the seeded categories.
-- * events.slug (unique, from title + Berlin date, kept by a trigger;
--   stays stable once the event has an approved description) and
--   events.public_hidden (Events team's escape hatch for the public site).
--
-- down: supabase/rollback/20261213_appreciation.down.sql (all six, newest first)
-- ============================================================

create extension if not exists unaccent with schema extensions;

-- ── Feature flag ────────────────────────────────────────────────────────────
insert into public.app_settings (key, value) values ('appreciation', 'false')
on conflict (key) do nothing;

-- Whether a feature flag is on. Only known flags are answered (other
-- settings stay members-only); anon may ask (the public site, /feedback).
create or replace function public.feature_enabled(feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case when jsonb_typeof(s.value) = 'boolean' then (s.value)::text::boolean
                when jsonb_typeof(s.value) = 'string' then (s.value #>> '{}') in ('true', 'on', '1')
                else false end
    from public.app_settings s
    where s.key = feature and feature in ('appreciation')
  ), false);
$$;
revoke all on function public.feature_enabled(text) from public;
grant execute on function public.feature_enabled(text) to anon, authenticated, service_role;

-- ── Semesters ───────────────────────────────────────────────────────────────
-- "2026-2" for a moment (its Berlin date).
create or replace function public.semester_of(at_time timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when extract(month from (at_time at time zone 'Europe/Berlin')) between 4 and 9
      then extract(year from (at_time at time zone 'Europe/Berlin'))::int || '-1'
    when extract(month from (at_time at time zone 'Europe/Berlin')) >= 10
      then extract(year from (at_time at time zone 'Europe/Berlin'))::int || '-2'
    else (extract(year from (at_time at time zone 'Europe/Berlin'))::int - 1) || '-2'
  end;
$$;

-- First and last day of a semester ("2026-2" → 2026-10-01 … 2027-03-31).
create or replace function public.semester_bounds(semester text, out starts_on date, out ends_on date)
language sql
immutable
set search_path = ''
as $$
  select case when split_part(semester, '-', 2) = '1' then make_date(split_part(semester, '-', 1)::int, 4, 1) else make_date(split_part(semester, '-', 1)::int, 10, 1) end,
         case when split_part(semester, '-', 2) = '1' then make_date(split_part(semester, '-', 1)::int, 9, 30) else make_date(split_part(semester, '-', 1)::int + 1, 3, 31) end
  where semester ~ '^[0-9]{4}-[12]$';
$$;

-- "Winter 2026/27", "Summer 2027".
create or replace function public.semester_label(semester text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when semester !~ '^[0-9]{4}-[12]$' then null
    when split_part(semester, '-', 2) = '1' then 'Summer ' || split_part(semester, '-', 1)
    else 'Winter ' || split_part(semester, '-', 1) || '/' || lpad(((split_part(semester, '-', 1)::int + 1) % 100)::text, 2, '0')
  end;
$$;

-- 1-based week of a day within its semester: week 1 is the (Monday-based)
-- week holding the semester's first day.
create or replace function public.semester_week(semester text, day date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select ((day - (date_trunc('week', b.starts_on::timestamp))::date) / 7) + 1
  from public.semester_bounds(semester) b;
$$;

-- How many weeks the semester has (week of its last day).
create or replace function public.semester_weeks(semester text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select public.semester_week(semester, b.ends_on) from public.semester_bounds(semester) b;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['semester_of(timestamptz)', 'semester_bounds(text)', 'semester_label(text)', 'semester_week(text, date)', 'semester_weeks(text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end;
$$;

-- ── Visibility and onboarding ───────────────────────────────────────────────
create type public.visibility_level as enum ('public', 'members', 'hidden');

alter table public.profiles
  add column visibility_quilt         public.visibility_level not null default 'public',
  add column visibility_constellation public.visibility_level not null default 'public',
  add column visibility_screens       public.visibility_level not null default 'public',
  add column onboarding_completed_at  timestamptz;

comment on column public.profiles.visibility_quilt is 'Name on the Semester Quilt (and as organiser on the public site): public, members (unnamed on public surfaces), hidden (an unlabelled dot everywhere).';
comment on column public.profiles.visibility_constellation is 'Star on the Constellation map: public, members (unnamed star on public surfaces), hidden (not drawn).';
comment on column public.profiles.visibility_screens is 'Public sugar notes to or from the member in show mode / on the public site: public, members (members-only screens), hidden (never).';
comment on column public.profiles.onboarding_completed_at is 'When the member saw the visibility step (Continue or Skip). Public surfaces name a member only after this.';

-- A member's first name for appreciation surfaces ("Ana" of "Ana Petrović").
create or replace function private.first_name(full_name text, email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(split_part(btrim(coalesce(full_name, '')), ' ', 1), ''),
    initcap(split_part(split_part(coalesce(email, ''), '@', 1), '.', 1))
  );
$$;
revoke all on function private.first_name(text, text) from public, anon, authenticated;

-- Whether a member may be named on a PUBLIC surface (public site, public
-- show mode) for a setting: the level is 'public' and the member has seen
-- the visibility step (decision 2026-12-13: nobody is named publicly
-- before they could choose).
create or replace function private.public_name_ok(level public.visibility_level, onboarded timestamptz)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select level = 'public' and onboarded is not null;
$$;
revoke all on function private.public_name_ok(public.visibility_level, timestamptz) from public, anon, authenticated;

-- The signed-in member changes their own settings; null keeps a setting.
create or replace function public.set_my_visibility(
  quilt public.visibility_level default null,
  constellation public.visibility_level default null,
  screens public.visibility_level default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  update public.profiles p set
    visibility_quilt = coalesce(quilt, p.visibility_quilt),
    visibility_constellation = coalesce(constellation, p.visibility_constellation),
    visibility_screens = coalesce(screens, p.visibility_screens)
  where p.id = auth.uid();
end;
$$;

-- Continue or Skip on the visibility step (once; later calls keep the first time).
create or replace function public.complete_onboarding()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  done timestamptz;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  update public.profiles p set onboarding_completed_at = coalesce(p.onboarding_completed_at, now())
  where p.id = auth.uid()
  returning p.onboarding_completed_at into done;
  return done;
end;
$$;

-- The signed-in member's own settings.
create or replace function public.my_visibility()
returns table (visibility_quilt public.visibility_level, visibility_constellation public.visibility_level, visibility_screens public.visibility_level, onboarding_completed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.visibility_quilt, p.visibility_constellation, p.visibility_screens, p.onboarding_completed_at
  from public.profiles p
  where p.id = auth.uid() and public.is_workspace_member();
$$;

revoke all on function public.set_my_visibility(public.visibility_level, public.visibility_level, public.visibility_level) from public, anon;
revoke all on function public.complete_onboarding() from public, anon;
revoke all on function public.my_visibility() from public, anon;
grant execute on function public.set_my_visibility(public.visibility_level, public.visibility_level, public.visibility_level) to authenticated;
grant execute on function public.complete_onboarding() to authenticated;
grant execute on function public.my_visibility() to authenticated;

-- ── Category colour families ────────────────────────────────────────────────
alter table public.event_categories
  add column family text not null default 'social'
    constraint event_categories_family_check check (family in ('party', 'trip', 'culture', 'sport', 'social'));
comment on column public.event_categories.family is 'Colour family of the appreciation visuals and the public site: party, trip, culture, sport, social (lib/appreciation/colors.ts).';

update public.event_categories c set family = m.family
from (values
  ('party & nightlife', 'party'),
  ('trips & excursions', 'trip'),
  ('hiking & outdoors', 'trip'),
  ('museums & culture', 'culture'),
  ('city tours & visits', 'culture'),
  ('festivals & traditions', 'culture'),
  ('creative workshops', 'culture'),
  ('movies & watch parties', 'culture'),
  ('karaoke & music', 'culture'),
  ('sports', 'sport'),
  ('dance & yoga', 'sport'),
  ('language & meet-ups', 'social'),
  ('social impact', 'social'),
  ('rally & scavenger hunt', 'social'),
  ('food & drinks', 'social'),
  ('games & quiz', 'social')
) as m (name, family)
where lower(c.name) = m.name;

-- ── Event slugs and the public escape hatch ─────────────────────────────────
alter table public.events
  add column slug text constraint events_slug_check check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 100),
  add column public_hidden boolean not null default false;
comment on column public.events.slug is 'URL name on the public site (/events/<slug>): title + Berlin date, unique; fixed once the description is approved.';
comment on column public.events.public_hidden is 'The Events team keeps this event off the public site.';

create or replace function private.slugify(title text)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(btrim(left(regexp_replace(lower(extensions.unaccent(coalesce(title, ''))), '[^a-z0-9]+', '-', 'g'), 70), '-'), ''),
    'event'
  );
$$;
revoke all on function private.slugify(text) from public, anon, authenticated;

-- A free slug for an event: "<title>-<yyyy-mm-dd>", then "-2", "-3" …
create or replace function private.event_slug(event uuid, title text, starts_at timestamptz)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  base text := private.slugify(title) || '-' || to_char(starts_at at time zone 'Europe/Berlin', 'YYYY-MM-DD');
  candidate text := base;
  n integer := 1;
begin
  while exists (select 1 from public.events e where e.slug = candidate and e.id is distinct from event) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;
revoke all on function private.event_slug(uuid, text, timestamptz) from public, anon, authenticated;

-- New events get a slug; a new title or date renames it only while the
-- event has no approved description yet (links shared after that keep working).
create or replace function private.keep_event_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.slug, '') = '' then
      new.slug := private.event_slug(new.id, new.title, new.starts_at);
    end if;
  elsif coalesce(new.slug, '') = ''
     or ((new.title, new.starts_at) is distinct from (old.title, old.starts_at)
         and new.slug is not distinct from old.slug
         and not exists (select 1 from public.descriptions d where d.event_id = new.id and d.status in ('approved', 'published'))) then
    new.slug := private.event_slug(new.id, new.title, new.starts_at);
  end if;
  return new;
end;
$$;
revoke all on function private.keep_event_slug() from public, anon, authenticated;

-- Backfill without the update triggers (no activity-log entries, no new updated_at).
alter table public.events disable trigger user;
update public.events e set slug = s.slug
from (
  select x.id,
         b.base || case when row_number() over (partition by b.base order by x.starts_at, x.created_at, x.id) > 1
                        then '-' || row_number() over (partition by b.base order by x.starts_at, x.created_at, x.id) else '' end as slug
  from public.events x
  cross join lateral (select private.slugify(x.title) || '-' || to_char(x.starts_at at time zone 'Europe/Berlin', 'YYYY-MM-DD') as base) b
) s
where e.id = s.id;
alter table public.events enable trigger user;

-- '' = "make one" (the trigger fills it before the check runs), so inserts need not give one.
alter table public.events alter column slug set default '', alter column slug set not null;

-- events.slug makes the local variable `slug` of set_pretix_ready()
-- (20261111000100) ambiguous inside its `update public.events`: the same
-- function with the variable renamed to page_slug, nothing else changed.
create or replace function public.set_pretix_ready(event uuid, ready boolean, link text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post uuid;
  clean text := nullif(trim(coalesce(set_pretix_ready.link, '')), '');
  page_slug text;
begin
  perform private.require_comms();
  if clean is not null and clean !~ '^https?://' then
    raise exception 'Paste the link of the pretix page (https://…)' using errcode = '22023';
  end if;
  if not exists (select 1 from public.publication_channels c where c.key = 'pretix' and c.enabled) then
    raise exception 'pretix is switched off (Admin → Publishing channels)' using errcode = '22023';
  end if;
  if ready then
    if clean is null then
      raise exception 'Paste the link of the pretix page – Finance matches the ticket sales to the event by it' using errcode = '22023';
    end if;
    page_slug := private.pretix_slug_of(clean);
    if page_slug is null then
      raise exception 'This is not the link of a pretix event page (https://pretix.eu/<organizer>/<event>/)' using errcode = '22023';
    end if;
    if exists (select 1 from public.events e where lower(e.pretix_slug) = lower(page_slug) and e.id <> event) then
      raise exception 'Another event has this pretix page already' using errcode = '22023';
    end if;
  end if;
  select p.id into post
  from public.publication_posts p
  join public.publication_post_events pe on pe.post_id = p.id
  where pe.event_id = event and p.channel = 'pretix' and p.status = 'published'
  order by p.published_at
  limit 1;

  if ready then
    update public.events e set pretix_slug = page_slug where e.id = event and e.pretix_slug is distinct from page_slug;
    update public.pretix_orders o set event_id = event where lower(o.event_slug) = lower(page_slug) and o.event_id is distinct from event;
    if post is not null then
      update public.publication_posts p set link = clean where p.id = post and p.link is distinct from clean;
      if found then
        perform private.log_post(post, 'update', jsonb_build_object('link', clean));
      end if;
      return;
    end if;
    perform private.check_post_event(event);
    insert into public.publication_posts (channel, scheduled_for, status, link, published_at, published_by)
    values ('pretix', now(), 'published', clean, now(), public.auth_email())
    returning id into post;
    insert into public.publication_post_events (post_id, event_id) values (post, event);
    perform private.log_post(post, 'insert', jsonb_build_object('published', true));
    perform private.enqueue_job('chat.channel_published', jsonb_build_object('event_id', event, 'channel', 'pretix'),
      'chat.channel_published:pretix:' || event, event);
    return;
  end if;

  -- Not ready (after all): every pretix post of the event goes; a bundle only loses the event.
  for post in
    select p.id from public.publication_posts p join public.publication_post_events pe on pe.post_id = p.id
    where pe.event_id = event and p.channel = 'pretix' and p.status <> 'skipped'
  loop
    perform private.log_post(post, 'delete', '{}');
    delete from public.publication_post_events pe where pe.post_id = post and pe.event_id = event;
    delete from public.publication_posts p where p.id = post and not exists (select 1 from public.publication_post_events pe where pe.post_id = post);
  end loop;
end;
$$;

create unique index events_slug_idx on public.events(slug);

create trigger events_keep_slug before insert or update on public.events
  for each row execute function private.keep_event_slug();

-- Only the Events team changes the slug or hides an event from the public
-- site (the OC's limits, 20261104000200, plus slug and public_hidden).
create or replace function public.guard_event_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated'
     or coalesce(current_setting('mesa.system_update', true), '') = 'on'
     or public.has_role('events') then
    return new;
  end if;
  -- An OC: location, price, capacity.
  if (new.starts_at, new.ends_at) is distinct from (old.starts_at, old.ends_at) then
    raise exception 'Only the Events team changes the date' using errcode = '42501';
  end if;
  if (new.cycle_id, new.series_id, new.title, new.type, new.helpers_needed, new.ocs_needed, new.visibility,
      new.chat_space_name, new.chat_space_url, new.chat_space_requested_at, new.proposed_by, new.created_by,
      new.slug, new.public_hidden)
     is distinct from
     (old.cycle_id, old.series_id, old.title, old.type, old.helpers_needed, old.ocs_needed, old.visibility,
      old.chat_space_name, old.chat_space_url, old.chat_space_requested_at, old.proposed_by, old.created_by,
      old.slug, old.public_hidden) then
    raise exception 'Only the Events team can change this' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    raise exception 'Decide on the event page whether an under-staffed event runs' using errcode = '42501';
  end if;
  return new;
end;
$$;
