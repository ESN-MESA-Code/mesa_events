-- ============================================================
-- MESA Events Platform – participant feedback UI (M2) and public event
-- covers (2026-12-13)
--
-- * sugar_event_pending(event): the participant thank-yous of one event
--   that wait for an OK, for the event page's "Participant notes waiting
--   for your OK" (its active OC and Board/HR – whoever may approve them;
--   sugar_pending_for_me() leaves Board/HR out and covers every event,
--   sugar_admin_queue() leaves the OC out).
-- * sugar_participant_waiting(events): how many of them wait per event,
--   for a hint on Home (only events the viewer may decide on).
-- * Event covers for the public website: a PUBLIC storage bucket
--   `event-covers` (images up to 5 MB), events.cover_image_path
--   ("<event id>/<uuid>.<ext>"), set through set_event_cover() by the
--   event's active OC and the Events and Comms teams only (storage
--   policies the same); site_events.cover_image_url is the object's public
--   path "/storage/v1/object/public/event-covers/<path>" (the database does
--   not know its own address – lib/public-data resolves it against
--   NEXT_PUBLIC_SUPABASE_URL, the shape next.config.ts optimises).
--
-- Additive and idempotent. down:
--   drop function if exists public.sugar_event_pending(uuid), public.sugar_participant_waiting(uuid[]),
--     public.set_event_cover(uuid, text), public.may_edit_event_cover(text), private.guard_event_cover();
--   drop trigger if exists events_guard_cover on public.events;
--   (storage policies "Event covers: …"); delete from storage.buckets where id = 'event-covers' (after emptying it);
--   alter table public.events drop column if exists cover_image_path;
--   and re-create private.site_events_rows() from 20261213000500 (cover null).
-- ============================================================

-- ── Participant notes of an event waiting for an OK ─────────────────────────
-- One row per thank-you (a batch to several OCs once), oldest first, with
-- the first names of everyone it went to.
create or replace function public.sugar_event_pending(event uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.v from (
    select distinct on (coalesce(n.batch_id, n.id)) n.created_at, n.id,
           private.sugar_view(n) || jsonb_build_object(
             'batch_size', case when n.batch_id is null then 1 else (select count(*) from public.sugar_notes b where b.batch_id = n.batch_id) end,
             'recipients', (
               select coalesce(jsonb_agg(private.first_name(p.full_name, p.email) order by private.first_name(p.full_name, p.email)), '[]'::jsonb)
               from public.sugar_notes b join public.profiles p on p.id = b.recipient_member_id
               where (n.batch_id is not null and b.batch_id = n.batch_id) or b.id = n.id)
           ) as v
    from public.sugar_notes n
    where n.event_id = sugar_event_pending.event
      and n.source = 'participant' and n.status = 'pending'
      and private.sugar_can_approve(n)
    order by coalesce(n.batch_id, n.id), coalesce(n.recipient_member_id = auth.uid(), false) desc, n.created_at
  ) s
  order by s.created_at, s.id;
$$;

-- Per event: participant thank-yous waiting for the viewer's OK (events
-- where they may not decide are left out; at most 50 events per call).
create or replace function public.sugar_participant_waiting(event_ids uuid[])
returns table (event_id uuid, event_title text, waiting integer)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, count(distinct coalesce(n.batch_id, n.id))::integer
  from public.events e
  join public.sugar_notes n on n.event_id = e.id
  where e.id = any (event_ids[1:50])
    and n.source = 'participant' and n.status = 'pending'
    and private.sugar_can_approve(n)
  group by e.id, e.title, e.starts_at
  order by e.starts_at desc;
$$;

revoke all on function public.sugar_event_pending(uuid) from public, anon;
revoke all on function public.sugar_participant_waiting(uuid[]) from public, anon;
grant execute on function public.sugar_event_pending(uuid) to authenticated;
grant execute on function public.sugar_participant_waiting(uuid[]) to authenticated;

-- ── Event covers ────────────────────────────────────────────────────────────
alter table public.events add column if not exists cover_image_path text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_cover_image_path_check') then
    alter table public.events add constraint events_cover_image_path_check check (
      cover_image_path is null
      or (cover_image_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif)$'
          and split_part(cover_image_path, '/', 1) = id::text)
    );
  end if;
end;
$$;
comment on column public.events.cover_image_path is 'Cover photo for the public website: object "<event id>/<uuid>.<ext>" in the public bucket event-covers (set_event_cover()); only photos everyone shown agreed to.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('event-covers', 'event-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Whether the signed-in member may upload / replace / remove covers in the
-- object's folder (= the event): its active OC, the Events and Comms teams.
create or replace function public.may_edit_event_cover(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  folder text := split_part(coalesce(object_name, ''), '/', 1);
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not public.is_workspace_member() then
    return false;
  end if;
  return exists (select 1 from public.events e where e.id = folder::uuid)
     and (public.is_event_oc(folder::uuid) or public.has_role('events') or public.has_role('comms'));
end;
$$;
revoke all on function public.may_edit_event_cover(text) from public, anon;
grant execute on function public.may_edit_event_cover(text) to authenticated;

drop policy if exists "Event covers: the OC, Events and Comms upload" on storage.objects;
drop policy if exists "Event covers: the OC, Events and Comms replace" on storage.objects;
drop policy if exists "Event covers: the OC, Events and Comms list" on storage.objects;
drop policy if exists "Event covers: the OC, Events and Comms remove" on storage.objects;
create policy "Event covers: the OC, Events and Comms upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
create policy "Event covers: the OC, Events and Comms replace"
  on storage.objects for update to authenticated
  using (bucket_id = 'event-covers' and public.may_edit_event_cover(name))
  with check (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
-- Reading goes through the public URL; the API's list/remove need select.
create policy "Event covers: the OC, Events and Comms list"
  on storage.objects for select to authenticated
  using (bucket_id = 'event-covers' and public.may_edit_event_cover(name));
create policy "Event covers: the OC, Events and Comms remove"
  on storage.objects for delete to authenticated
  using (bucket_id = 'event-covers' and public.may_edit_event_cover(name));

-- The cover only changes through set_event_cover() (which checks the file).
create or replace function private.guard_event_cover()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cover_image_path is distinct from old.cover_image_path
     and coalesce(auth.jwt() ->> 'role', '') in ('authenticated', 'anon')
     and coalesce(current_setting('mesa.cover_update', true), '') <> 'on' then
    raise exception 'Change the cover on the event page' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_event_cover() from public, anon, authenticated;
drop trigger if exists events_guard_cover on public.events;
create trigger events_guard_cover before update of cover_image_path on public.events
  for each row execute function private.guard_event_cover();

-- Sets (path = an uploaded object of the event) or removes (null / '') the
-- cover. Returns the previous path, so the caller removes that file.
create or replace function public.set_event_cover(event uuid, path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := nullif(btrim(coalesce(path, '')), '');
  before text;
begin
  if not public.may_edit_event_cover(event::text || '/x') then
    raise exception 'Only the event''s OC and the Events and Comms teams change its cover' using errcode = '42501';
  end if;
  if clean is not null and (
       split_part(clean, '/', 1) <> event::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'event-covers' and o.name = clean)) then
    raise exception 'Upload the photo again' using errcode = '22023';
  end if;
  select e.cover_image_path into before from public.events e where e.id = event for update;
  if before is not distinct from clean then
    return null;
  end if;
  perform set_config('mesa.cover_update', 'on', true);
  update public.events set cover_image_path = clean where id = event;
  perform set_config('mesa.cover_update', '', true);
  perform private.log('event', event::text, 'update', event, null, jsonb_build_object('cover', clean is not null));
  return before;
end;
$$;
revoke all on function public.set_event_cover(uuid, text) from public, anon;
grant execute on function public.set_event_cover(uuid, text) to authenticated;

-- ── site_events.cover_image_url ─────────────────────────────────────────────
-- Same columns as 20261213000500; only the cover changes.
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
-- (Grants of 20261213000500 stay: create or replace keeps them.)
