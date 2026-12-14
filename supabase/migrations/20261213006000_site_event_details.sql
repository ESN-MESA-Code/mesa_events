-- Public website, 2026-12-14: the event description by its fields, so the
-- event page can lay it out (plan, what to bring, important notes) instead of
-- printing the Chat/Telegram text.
--
-- Only the parts of the approved text itself: no ESN Activities
-- classification, no drafts – the same words that description already shows.
--
-- down: create or replace cannot drop a column: drop view public.site_events,
--       re-create it from 20261213000500 (owner and grants too), then
--       drop function private.site_event_details(uuid).

create or replace function private.site_event_details(event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'hook', d.approved_fields ->> 'hook',
    'intro', d.approved_fields ->> 'intro',
    'program', d.approved_fields ->> 'program',
    'bring', d.approved_fields ->> 'bring',
    'importantHeading', d.approved_fields ->> 'importantHeading',
    'important', d.approved_fields ->> 'important',
    'weather', coalesce(d.approved_fields ->> 'weather', 'false') = 'true',
    'closing', d.approved_fields ->> 'closing',
    'priceNote', d.approved_fields ->> 'priceNote')
  from public.descriptions d
  join public.events e on e.id = d.event_id
  where d.event_id = site_event_details.event and d.approved_fields is not null and private.is_site_event(e);
$$;
revoke all on function private.site_event_details(uuid) from public, anon, authenticated;
-- As for the other site functions: run through the view only (no USAGE on schema private).
grant execute on function private.site_event_details(uuid) to appreciation_site, anon, authenticated, service_role;

create or replace view public.site_events with (security_invoker = false) as
  select r.*, private.site_event_details(r.id) as details from private.site_events_rows() r order by r.starts_at;
