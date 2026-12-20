-- ============================================================
-- MESA Events Platform – feedback on the app itself (round 2026-12-20).
--
-- Any member can send an idea, a wish for a change or a problem with the
-- app from the "Feedback" button in the header. IT (admin) reads them on the
-- Admin page: who sent it, their positions at the time, the page they were
-- on, and the message; and ticks them off when handled. Members read only
-- their own. Written only through the functions below.
-- ============================================================

create table public.app_feedback (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  -- 'idea': a feature or change they wish for; 'problem': something does not work.
  kind        text not null default 'idea' constraint app_feedback_kind_check check (kind in ('idea', 'problem')),
  message     text not null constraint app_feedback_message_check check (length(trim(message)) between 1 and 2000),
  -- The page they were on ("/events/…/hand-in"), path and query only.
  page        text not null default '' constraint app_feedback_page_check check (length(page) <= 500),
  -- Their positions when they sent it (roles change; the report should say who they were then).
  roles       public.app_role[] not null default '{}',
  done_at     timestamptz,
  done_by     text,
  created_at  timestamptz not null default now()
);
create index app_feedback_open_idx on public.app_feedback (created_at desc) where done_at is null;
create index app_feedback_profile_idx on public.app_feedback (profile_id, created_at desc);

alter table public.app_feedback enable row level security;
create policy "Admins read all feedback, members their own" on public.app_feedback for select to authenticated
  using (public.has_role('admin') or (public.is_workspace_member() and profile_id = auth.uid()));
revoke all on public.app_feedback from anon;
-- Writes only through the functions below.

-- A member sends feedback; at most 20 a day (a stuck button, not a limit on ideas).
create or replace function public.send_app_feedback(message text, page text default '', kind text default 'idea')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  id uuid;
begin
  if not public.is_workspace_member() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(message, '')), '') is null then
    raise exception 'Write what you would like to see' using errcode = '22023';
  end if;
  if coalesce(kind, 'idea') not in ('idea', 'problem') then
    raise exception 'Unknown kind' using errcode = '22023';
  end if;
  if (select count(*) from public.app_feedback f where f.profile_id = auth.uid() and f.created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is a lot of feedback for one day – try again tomorrow' using errcode = '22023';
  end if;
  insert into public.app_feedback (profile_id, kind, message, page, roles)
  values (auth.uid(), coalesce(kind, 'idea'), left(trim(message), 2000), left(coalesce(page, ''), 500), public.my_roles())
  returning app_feedback.id into id;
  return id;
end;
$$;
revoke all on function public.send_app_feedback(text, text, text) from public, anon;
grant execute on function public.send_app_feedback(text, text, text) to authenticated;

-- IT ticks feedback off (done) or reopens it.
create or replace function public.check_app_feedback(feedback uuid, done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Only IT can do this' using errcode = '42501';
  end if;
  update public.app_feedback f
  set done_at = case when done then now() else null end, done_by = case when done then public.auth_email() else null end
  where f.id = feedback;
  if not found then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.check_app_feedback(uuid, boolean) from public, anon;
grant execute on function public.check_app_feedback(uuid, boolean) to authenticated;

-- "Reset demo data" wipes feedback too.
create or replace function private.staging_wipe_lists()
returns table (table_name text, action text)
language sql
immutable
set search_path = ''
as $$
  select t, 'wipe' from unnest(array[
    'activity_log', 'app_feedback', 'assignment_drop_reasons', 'assignments', 'attendance_lists', 'attendance_reports',
    'calendar_feeds',
    'backup_runs', 'cancellation_requests', 'cash_box_changes', 'cash_boxes', 'cash_reports', 'comms_todos', 'description_versions', 'descriptions',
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
  select t, 'keep' from unnest(array[
    'app_settings', 'event_categories', 'internal_kind_settings', 'organiser_acknowledgements', 'profiles',
    'reimbursement_policies', 'reimbursement_rules', 'role_members'
  ]) as t;
$$;
revoke all on function private.staging_wipe_lists() from public, anon, authenticated;
