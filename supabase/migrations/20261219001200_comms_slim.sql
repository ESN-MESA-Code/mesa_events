-- ============================================================
-- MESA Events Platform – Comms without the posting schedule (round
-- 2026-12-19, second part).
--
-- The board asked to drop the advertising schedule: posts planned per
-- channel and day, the Telegram bot posting them, the Instagram content
-- list and the picture library. What stays:
--   * Comms reviews descriptions; an approved one goes to the event's Chat
--     space (descriptions, chat.publish_description).
--   * The pretix link per event – now a field on the event
--     (events.pretix_url), no longer a "pretix post". The website shows
--     the pretix page's text and links to it.
--   * ESN Activities (esn_uploads).
-- public.publication_status() keeps its shape for the event page and the
-- Comms overview, with three channels: chat, pretix, esn.
-- ============================================================

-- ── The pretix link on the event ───────────────────────────────────────────
alter table public.events
  add column pretix_url text constraint events_pretix_url_check check (pretix_url is null or (pretix_url ~ '^https://[^\s"<>]+$' and length(pretix_url) <= 500)),
  add column pretix_set_at timestamptz,
  add column pretix_set_by text;

comment on column public.events.pretix_url is 'The event''s pretix page (set by Comms, set_pretix_ready). The website reads its text and links to it.';

-- Carry over the published pretix "posts".
update public.events e
set pretix_url = p.link, pretix_set_at = p.published_at, pretix_set_by = p.published_by
from (
  select distinct on (pe.event_id) pe.event_id, p.link, p.published_at, p.published_by
  from public.publication_post_events pe
  join public.publication_posts p on p.id = pe.post_id
  where p.channel = 'pretix' and p.status = 'published' and p.link ~ '^https://[^\s"<>]+$' and length(p.link) <= 500
  order by pe.event_id, p.published_at desc nulls last
) p
where p.event_id = e.id;

-- Comms ticks "pretix page is up" with its link, or takes the tick back.
create or replace function public.set_pretix_ready(event uuid, ready boolean, link text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := nullif(trim(coalesce(set_pretix_ready.link, '')), '');
  page_slug text;
  had text;
begin
  perform private.require_comms();
  select e.pretix_url into had from public.events e where e.id = event for update;
  if not found then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if not ready then
    update public.events e set pretix_url = null, pretix_slug = null, pretix_set_at = null, pretix_set_by = null where e.id = event;
    perform private.log('events', event::text, 'update', event, null, jsonb_build_object('pretix_url', null));
    return;
  end if;
  if clean is null then
    raise exception 'Paste the link of the pretix page – the website shows its text and links to it' using errcode = '22023';
  end if;
  if clean !~ '^https://[^\s"<>]+$' or length(clean) > 500 then
    raise exception 'Paste the link of the pretix page (https://…)' using errcode = '22023';
  end if;
  page_slug := private.pretix_slug_of(clean);
  if page_slug is null then
    raise exception 'This is not the link of a pretix event page (https://pretix.eu/<organizer>/<event>/)' using errcode = '22023';
  end if;
  if exists (select 1 from public.events e where lower(e.pretix_slug) = lower(page_slug) and e.id <> event) then
    raise exception 'Another event has this pretix page already' using errcode = '22023';
  end if;
  update public.events e
  set pretix_url = clean, pretix_slug = page_slug,
      pretix_set_at = case when had is null then now() else e.pretix_set_at end,
      pretix_set_by = case when had is null then public.auth_email() else e.pretix_set_by end
  where e.id = event and e.pretix_url is distinct from clean;
  if found then
    perform private.log('events', event::text, 'update', event, null, jsonb_build_object('pretix_url', clean));
  end if;
  -- The first time: the event's Chat space hears that tickets are on sale.
  if had is null then
    perform private.enqueue_job('chat.channel_published', jsonb_build_object('event_id', event, 'channel', 'pretix'),
      'chat.channel_published:pretix:' || event, event);
  end if;
end;
$$;
revoke all on function public.set_pretix_ready(uuid, boolean, text) from public, anon;
grant execute on function public.set_pretix_ready(uuid, boolean, text) to authenticated;

-- ── The per-event status: Chat space, pretix, ESN Activities ──────────────
create or replace function public.publication_status(events uuid[])
returns table (event_id uuid, channel text, state text, at timestamptz, link text, by_whom text, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, c.key,
         case c.key
           when 'chat' then case when d.published_at is not null then 'published' when d.status = 'approved' then 'planned' else 'not_planned' end
           when 'pretix' then case when e.pretix_url is not null then 'published' else 'not_planned' end
           else case when u.event_id is not null then 'published' else 'not_planned' end
         end,
         case c.key when 'chat' then d.published_at when 'pretix' then e.pretix_set_at else u.uploaded_at end,
         case c.key when 'chat' then case when d.published_at is not null then e.chat_space_url end when 'pretix' then e.pretix_url else u.activity_url end,
         case c.key when 'chat' then d.published_by when 'pretix' then e.pretix_set_by else u.uploaded_by end,
         null::text
  from public.events e
  cross join (values ('chat', 1), ('pretix', 2), ('esn', 3)) as c(key, position)
  left join public.descriptions d on d.event_id = e.id
  left join public.esn_uploads u on u.event_id = e.id
  where e.id = any(events) and (public.is_team() or public.is_event_staff(e.id))
  order by e.id, c.position;
$$;
revoke all on function public.publication_status(uuid[]) from public, anon;
grant execute on function public.publication_status(uuid[]) to authenticated;

-- ── The website's event rows: the ticket link from the event ───────────────
create or replace function private.site_events_rows()
returns table (id uuid, slug text, title text, starts_at timestamptz, ends_at timestamptz, category text, family text, location text, meeting_point text, meeting_time time, price_cents integer, price_tba boolean, ticket_url text, cover_image_url text, description text, status text, organisers text[], updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.slug, e.title, e.starts_at, e.ends_at, c.name, coalesce(c.family, 'social'),
         e.location, e.meeting_point, e.meeting_time, e.price_cents, e.price_cents is null,
         case when e.status <> 'cancelled' then e.pretix_url end,
         -- The public object's path on the Supabase host (event-covers is a public bucket).
         case when e.cover_image_path is not null then '/storage/v1/object/public/event-covers/' || e.cover_image_path end,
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
-- (Grants of 20261213000500 stay: create or replace keeps them – the views run as their owner.)

-- ── Drop the schedule ──────────────────────────────────────────────────────
-- Every function that reads or writes the post tables (but the three above).
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.proname in ('set_channel_enabled', 'log_post', 'mark_post_published', 'publish_post_now', 'post_published',
                        'add_to_post', 'reorder_post', 'move_post', 'edit_post', 'remove_from_post', 'skip_post', 'delete_post',
                        'post_changed', 'confirm_post', 'plan_everywhere', 'set_post_event_picture', 'set_default_picture',
                        'create_post', 'update_post_content', 'check_post_event')
  loop
    execute format('drop function %s cascade', f.sig);
  end loop;
end;
$$;

drop table public.publication_post_events;
drop table public.publication_posts;
drop table public.publication_channels;
drop table public.advertising_pictures;
drop table if exists public.fake_telegram_messages;

-- The pictures' storage policies. The buckets themselves stay (Supabase
-- refuses deleting storage rows from SQL); without policies only the
-- service role reads them. Empty them in the Supabase dashboard if wanted.
drop policy if exists "Comms uploads advertising pictures" on storage.objects;
drop policy if exists "Comms removes advertising pictures" on storage.objects;
drop policy if exists "Comms, Events and executives see advertising pictures" on storage.objects;
drop policy if exists "Comms uploads post pictures" on storage.objects;
drop policy if exists "Comms reads post pictures" on storage.objects;
drop policy if exists "Comms removes post pictures" on storage.objects;

-- "Reset demo data" no longer knows the dropped tables.
create or replace function private.staging_wipe_lists()
returns table (table_name text, action text)
language sql
immutable
set search_path = ''
as $$
  select t, 'wipe' from unnest(array[
    'activity_log', 'assignment_drop_reasons', 'assignments', 'attendance_lists', 'attendance_reports',
    'calendar_feeds',
    'backup_runs', 'cancellation_requests', 'cash_box_changes', 'cash_boxes', 'cash_reports', 'description_versions', 'descriptions',
    'esn_access_tokens', 'event_budgets', 'esn_uploads', 'event_chat_members', 'event_feedback', 'event_formats', 'event_ideas', 'event_photo_folders',
    'event_reports', 'event_series', 'event_stats', 'events', 'fake_chat_members', 'fake_chat_messages',
    'fake_chat_spaces', 'fake_directory_members', 'fake_drive_files', 'fake_drive_folders',
    'feedback_throttle', 'idea_partners', 'internal_attendance', 'internal_event_people', 'internal_events', 'jobs',
    'participants', 'payout_batches', 'payout_details', 'planning_cycles', 'preapprovals',
    'profile_payout_details', 'receipts',
    'reimbursements', 'reviews', 'room_requests', 'sugar_notes', 'sugar_reactions', 'sugar_reports', 'sugar_seen',
    'trip_budgets', 'volunteer_blacklist', 'volunteer_choices', 'volunteer_responses'
  ]) as t
  union all
  -- reimbursement_policies/rules: versions after the first are removed;
  -- role_members: demo members' rows are removed.
  select t, 'keep' from unnest(array[
    'app_settings', 'event_categories', 'internal_kind_settings', 'organiser_acknowledgements', 'profiles',
    'reimbursement_policies', 'reimbursement_rules', 'role_members'
  ]) as t;
$$;
revoke all on function private.staging_wipe_lists() from public, anon, authenticated;

-- Waiting Telegram jobs have nothing to post any more.
delete from public.jobs where kind = 'telegram.publish_post' and status in ('pending', 'failed');
