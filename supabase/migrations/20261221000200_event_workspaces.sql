-- ============================================================
-- MESA Events Platform – the event's workspace in Drive (2026-12-21)
--
-- Every running event gets a folder on the shared drive,
-- "Event workspaces/<semester>/<yyyy-MM-dd Title>", made by itself
-- (drive.sync_workspace) when the event is confirmed. The app keeps two
-- Google Docs in it up to date – "Event description" (the post as written)
-- and "Event info" (details, team, playbook, facts) – and the team puts its
-- own material next to them (a scavenger hunt's route, riddles, maps,
-- sign-up sheets …). The next run of the event lists the last run's files and
-- copies them into its own workspace with one click (drive.copy_material).
--
-- * event_workspaces – the folder and the files last seen in it (the Playbook
--   tab lists them without asking Drive); read by who reads the event, written
--   by the jobs only.
-- * request_workspace_sync(event) – "Refresh now" / "Create it now";
--   copy_workspace_material(event, from_event) – take over a run's files.
-- * Triggers sync the workspace when the event is confirmed, its description
--   changes state, or its playbook is saved.
-- ============================================================

create table public.event_workspaces (
  event_id           uuid primary key references public.events(id) on delete cascade,
  folder_id          text,
  folder_url         text,
  folder_path        text,
  description_doc_id text,
  info_doc_id        text,
  -- [{"id", "name", "mime_type", "url", "folder": bool, "app": bool, "modified_at"}] – the folder's top level.
  files              jsonb not null default '[]' constraint event_workspaces_files_check check (jsonb_typeof(files) = 'array'),
  synced_at          timestamptz,
  sync_error         text constraint event_workspaces_error_check check (length(sync_error) <= 500),
  -- Copied in from another run's workspace (the last copy).
  copied_from        uuid references public.events(id) on delete set null,
  copied_at          timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger event_workspaces_updated_at before update on public.event_workspaces for each row execute function public.set_updated_at();

alter table public.event_workspaces enable row level security;
create policy "Who reads the event reads its workspace"
  on public.event_workspaces for select to authenticated
  using (public.can_read_event(event_id));
revoke insert, update, delete, truncate on public.event_workspaces from anon, authenticated;
revoke all on public.event_workspaces from anon;

-- One coalescing sync per event, a little later (saves in a row make one sync).
create or replace function private.enqueue_workspace_sync(event uuid, delay interval default '20 seconds')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_job('drive.sync_workspace', jsonb_build_object('event_id', event), 'drive.sync_workspace:' || event, event, true, delay);
end;
$$;
revoke all on function private.enqueue_workspace_sync(uuid, interval) from public, anon, authenticated;

create or replace function public.request_workspace_sync(event uuid)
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
  if not (public.is_event_staff(event) or public.has_role('events')) then
    raise exception 'Only the event''s OC and helpers (or the Events team) do this' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') then
    raise exception 'The workspace is made for running events' using errcode = '22023';
  end if;
  perform private.enqueue_workspace_sync(event, '0');
end;
$$;
revoke all on function public.request_workspace_sync(uuid) from public, anon;
grant execute on function public.request_workspace_sync(uuid) to authenticated;

create or replace function public.copy_workspace_material(event uuid, from_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) or not public.can_read_event(from_event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.is_event_staff(event) or public.has_role('events')) then
    raise exception 'Only the event''s OC and helpers (or the Events team) do this' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') then
    raise exception 'The workspace is made for running events' using errcode = '22023';
  end if;
  if event = from_event then
    raise exception 'Pick another run' using errcode = '22023';
  end if;
  if not exists (select 1 from public.event_workspaces w where w.event_id = from_event and w.folder_id is not null) then
    raise exception 'That run has no workspace' using errcode = '22023';
  end if;
  perform private.enqueue_job('drive.copy_material', jsonb_build_object('event_id', event, 'from_event_id', from_event),
                              'drive.copy_material:' || event || ':' || from_event, event, true);
end;
$$;
revoke all on function public.copy_workspace_material(uuid, uuid) from public, anon;
grant execute on function public.copy_workspace_material(uuid, uuid) to authenticated;

-- The facts for the info Doc: the job (service role) only.
create or replace function public.playbook_facts_for_job(event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.playbook_facts(event);
$$;
revoke all on function public.playbook_facts_for_job(uuid) from public, anon, authenticated;
grant execute on function public.playbook_facts_for_job(uuid) to service_role;

-- ── Syncing by itself ───────────────────────────────────────────────────────
-- Made when an event becomes confirmed (not for events inserted as they are:
-- imported history, tests); renamed or moved events and description changes
-- only refresh a workspace that exists. Playbook saves always sync (the
-- team's own action).
create or replace function private.workspace_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('confirmed', 'understaffed', 'completed') and (
       (old.status is distinct from new.status and old.status not in ('confirmed', 'understaffed', 'completed'))
    or ((old.title is distinct from new.title or old.starts_at is distinct from new.starts_at)
        and exists (select 1 from public.event_workspaces w where w.event_id = new.id and w.folder_id is not null))
  ) then
    perform private.enqueue_workspace_sync(new.id);
  end if;
  return null;
end;
$$;
create trigger workspace_on_event after update on public.events for each row execute function private.workspace_on_event();

create or replace function private.workspace_on_description()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.status is distinct from new.status or old.published_at is distinct from new.published_at)
     and exists (select 1 from public.event_workspaces w where w.event_id = new.event_id and w.folder_id is not null) then
    perform private.enqueue_workspace_sync(new.event_id);
  end if;
  return null;
end;
$$;
create trigger workspace_on_description after update on public.descriptions for each row execute function private.workspace_on_description();

create or replace function private.workspace_on_playbook()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_workspace_sync(new.event_id, '1 minute');
  return null;
end;
$$;
create trigger workspace_on_playbook after insert or update on public.event_playbooks for each row execute function private.workspace_on_playbook();

revoke all on function private.workspace_on_event() from public, anon, authenticated;
revoke all on function private.workspace_on_description() from public, anon, authenticated;
revoke all on function private.workspace_on_playbook() from public, anon, authenticated;

-- Events running now or soon, and the last semester's (for their material), get theirs.
select private.enqueue_workspace_sync(e.id, '0')
from public.events e
where e.status in ('confirmed', 'understaffed', 'completed') and e.starts_at > now() - interval '180 days';

-- ── "Reset demo data" knows the new tables ─────────────────────────────────
create or replace function private.staging_wipe_lists()
returns table (table_name text, action text)
language sql
immutable
set search_path = ''
as $$
  select t, 'wipe' from unnest(array[
    'activity_log', 'app_feedback', 'assignment_drop_reasons', 'assignments', 'attendance_lists', 'attendance_reports',
    'big_event_applications', 'big_event_calls', 'big_event_invites',
    'calendar_feeds',
    'backup_runs', 'cancellation_requests', 'cash_box_changes', 'cash_boxes', 'cash_reports', 'comms_todos', 'description_versions', 'descriptions',
    'esn_access_tokens', 'event_budgets', 'esn_uploads', 'event_chat_members', 'event_feedback', 'event_formats', 'event_ideas', 'event_photo_folders', 'event_playbooks', 'event_workspaces',
    'event_reports', 'event_series', 'event_stats', 'events', 'fake_chat_members', 'fake_chat_messages',
    'fake_chat_spaces', 'fake_directory_members', 'fake_drive_files', 'fake_drive_folders',
    'feedback_throttle', 'idea_partners', 'internal_attendance', 'internal_event_people', 'internal_events', 'jobs',
    'participants', 'payout_batches', 'payout_details', 'planning_cycles', 'preapprovals',
    'profile_payout_details', 'receipts',
    'reimbursements', 'reviews', 'room_requests', 'sugar_notes', 'sugar_reactions', 'sugar_reports', 'sugar_seen',
    'trip_budgets', 'volunteer_blacklist', 'volunteer_choices', 'volunteer_responses'
  ]) as t
  union all
  select t, 'keep' from unnest(array[
    'app_settings', 'event_categories', 'internal_kind_settings', 'organiser_acknowledgements', 'profiles',
    'reimbursement_policies', 'reimbursement_rules', 'role_members'
  ]) as t;
$$;
revoke all on function private.staging_wipe_lists() from public, anon, authenticated;

-- ── The fake Drive (local and staging) ──────────────────────────────────────
-- Google Docs the app writes keep their HTML here, so /api/fake-drive/<id> can show them.
alter table public.fake_drive_files add column content text;
alter table public.fake_drive_files add column modified_at timestamptz not null default now();
