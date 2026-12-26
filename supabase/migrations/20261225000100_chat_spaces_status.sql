-- ============================================================
-- Event Chat spaces (2026-12-25): fewer people, one status message.
--
-- 1. Next to the OC and the helpers, only the Events, Comms, HR and Board
--    teams are in an event's space (found in the production test: the whole
--    executive board made 34 people per space). Finance joins only while it
--    discusses an event's pricing there – the person who asked.
--    Keep in step with CHAT_SPACE_ROLES in lib/roles.ts.
-- 2. One status message per space, kept up to date by editing it (job
--    'chat.status_card'): event_chat_status remembers it.
-- ============================================================

-- ── 1. Who is in a space ────────────────────────────────────────────────────

create or replace function public.chat_space_roster(event uuid)
returns table (email text, full_name text, kind text)
language sql
stable
security definer
set search_path = ''
as $$
  with staff as (
    select p.email, p.full_name, a.role
    from public.assignments a join public.profiles p on p.id = a.profile_id
    where a.event_id = event and a.status = 'active'
  ), team as (
    select r.email from public.role_members r where r.role in ('events', 'comms', 'hr', 'board')
    union
    -- "Let's talk in the Chat space": whoever from Finance opened the discussion of the pricing.
    select b.reviewed_by from public.event_budgets b
    where b.event_id = event and b.status = 'discussing' and b.reviewed_by is not null
  )
  select s.email, s.full_name, s.role from staff s
  union
  select t.email, coalesce(p.full_name, t.email), 'team'
  from team t left join public.profiles p on p.email = t.email
  where not exists (select 1 from staff s where s.email = t.email);
$$;
revoke all on function public.chat_space_roster(uuid) from public, anon, authenticated;
grant execute on function public.chat_space_roster(uuid) to service_role;

create or replace function private.sync_chat_after_team_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev uuid;
begin
  if coalesce(new.role, old.role) not in ('events', 'comms', 'hr', 'board') then
    return null;
  end if;
  for ev in select id from public.events where chat_space_requested_at is not null and starts_at > now() loop
    perform private.enqueue_job('chat.sync_members', jsonb_build_object('event_id', ev), 'chat.sync_members:' || ev, ev, true);
  end loop;
  return null;
end;
$$;
revoke all on function private.sync_chat_after_team_change() from public, anon, authenticated;

-- Finance joins and leaves with the discussion.
create or replace function private.sync_chat_after_budget_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.status = 'discussing' or new.status = 'discussing')
     and (old.status, old.reviewed_by) is distinct from (new.status, new.reviewed_by)
     and exists (select 1 from public.events e where e.id = new.event_id and e.chat_space_requested_at is not null) then
    perform private.enqueue_job('chat.sync_members', jsonb_build_object('event_id', new.event_id), 'chat.sync_members:' || new.event_id, new.event_id, true);
  end if;
  return null;
end;
$$;
revoke all on function private.sync_chat_after_budget_change() from public, anon, authenticated;
create trigger sync_chat_after_budget_change after update on public.event_budgets
  for each row execute function private.sync_chat_after_budget_change();

-- ── 2. The status message ───────────────────────────────────────────────────

create table public.event_chat_status (
  event_id     uuid primary key references public.events(id) on delete cascade,
  message_name text not null,
  -- Only its author can edit a message: the bot user (text) or the Chat app (a card).
  posted_as    text not null default 'user' constraint event_chat_status_posted_as_check check (posted_as in ('user', 'app')),
  pinned       boolean not null default false,
  -- What it says now: unchanged, nothing is sent.
  content_hash text not null,
  updated_at   timestamptz not null default now()
);
alter table public.event_chat_status enable row level security;
revoke all on public.event_chat_status from anon, authenticated;
grant all on public.event_chat_status to service_role;

-- The fake Chat shows them too (tests, Demo outbox).
alter table public.fake_chat_messages
  add column card jsonb,
  add column pinned boolean not null default false;

create or replace function private.enqueue_chat_status(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.events e where e.id = event and e.chat_space_name is not null and e.starts_at > now() - interval '60 days') then
    perform private.enqueue_job('chat.status_card', jsonb_build_object('event_id', event), 'chat.status_card:' || event, event, true);
  end if;
end;
$$;
revoke all on function private.enqueue_chat_status(uuid) from public, anon, authenticated;

-- Rows of an event's parts: roster, description, pricing, list, photos, report, cash box, receipts.
create or replace function private.chat_status_on_part()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev uuid := coalesce(new.event_id, old.event_id);
begin
  if ev is not null then
    perform private.enqueue_chat_status(ev);
  end if;
  return null;
end;
$$;
revoke all on function private.chat_status_on_part() from public, anon, authenticated;

create or replace function private.chat_status_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_chat_status(new.id);
  return null;
end;
$$;
revoke all on function private.chat_status_on_event() from public, anon, authenticated;

create trigger chat_status_on_event
  after update of title, starts_at, ends_at, status, location, address_street, address_postal_code, address_city,
    meeting_point, meeting_street, meeting_postal_code, meeting_city, meeting_time, helpers_needed, description_deadline, chat_space_name on public.events
  for each row execute function private.chat_status_on_event();
create trigger chat_status_on_roster after insert or update or delete on public.assignments
  for each row execute function private.chat_status_on_part();
-- Not on every autosave of the text, only when its state moves.
create trigger chat_status_on_description after insert or update of status, published_at on public.descriptions
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_budget after insert or update of status on public.event_budgets
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_list after update of signed_off_at on public.attendance_lists
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_photos after insert or update of folder_url, photo_count, marked_uploaded_at, no_photos_at on public.event_photo_folders
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_report after insert on public.event_reports
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_cash after insert or update of opening_counted_at, closed_at on public.cash_reports
  for each row execute function private.chat_status_on_part();
create trigger chat_status_on_claim after insert or update of status or delete on public.reimbursements
  for each row execute function private.chat_status_on_part();

-- The stage also moves with the clock (event day, hand-in): looked at every
-- quarter of an hour around the event; the job sends nothing when nothing changed.
create or replace function private.refresh_chat_status()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer := 0;
  ev uuid;
begin
  for ev in
    select e.id from public.events e
    where e.chat_space_name is not null
      and e.starts_at > now() - interval '3 days' and e.starts_at < now() + interval '1 day'
  loop
    perform private.enqueue_chat_status(ev);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function private.refresh_chat_status() from public, anon, authenticated;
select cron.schedule('refresh-chat-status', '*/15 * * * *', $$select private.refresh_chat_status()$$);

-- Spaces that already exist: the people who no longer belong leave, and the status message comes.
-- In a quarter of an hour: until the deploy is through, the jobs run in the previous app, which does not
-- know the status message and cannot remove people from a space (fixed 2026-12-26, lib/google/chat.ts).
do $$
declare
  ev uuid;
begin
  for ev in select id from public.events where chat_space_name is not null and starts_at > now() loop
    perform private.enqueue_job('chat.sync_members', jsonb_build_object('event_id', ev), 'chat.sync_members:' || ev, ev, true, interval '15 minutes');
    perform private.enqueue_job('chat.status_card', jsonb_build_object('event_id', ev), 'chat.status_card:' || ev, ev, true, interval '15 minutes');
  end loop;
end;
$$;

-- ── Staging: the reset knows the new table ──────────────────────────────────
do $$
declare
  def text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
begin
  if position('''event_chat_members''' in def) = 0 then
    raise exception 'staging_wipe_lists() looks different than expected';
  end if;
  execute replace(def, '''event_chat_members''', '''event_chat_members'', ''event_chat_status''');
end;
$$;
