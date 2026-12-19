-- ============================================================
-- MESA Events Platform – Comms' advertising to-do list (round 2026-12-19).
--
-- In place of the posting schedule: a plain list of who advertises which
-- event where and when, ticked off when done. Nothing is posted by the
-- platform. Comms writes the list; whoever a task is for ticks it off too.
-- ============================================================

create table public.comms_todos (
  id             uuid primary key default gen_random_uuid(),
  -- The event it advertises; null for something general ("This week" story).
  event_id       uuid references public.events (id) on delete cascade,
  -- Where / what: "Instagram story", "Telegram post", "WhatsApp groups" …
  what           text not null constraint comms_todos_what_check check (length(trim(what)) between 1 and 200),
  -- Who does it (a Comms member's address); null: anyone of Comms.
  assignee_email text constraint comms_todos_assignee_check check (assignee_email is null or assignee_email ~ '^[^@\s]+@[^@\s]+$'),
  due_at         timestamptz not null,
  note           text not null default '' constraint comms_todos_note_check check (length(note) <= 1000),
  done_at        timestamptz,
  done_by        text,
  created_by     text default public.auth_email(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index comms_todos_due_idx on public.comms_todos (due_at) where done_at is null;
create index comms_todos_event_idx on public.comms_todos (event_id);
create trigger comms_todos_updated_at before update on public.comms_todos for each row execute function public.set_updated_at();

alter table public.comms_todos enable row level security;
-- Comms, Events and the Board read the list; members read the tasks that are theirs.
create policy "Comms, Events, the Board and the assignee read to-dos" on public.comms_todos for select to authenticated
  using (public.has_role('comms') or public.has_role('events') or public.is_board()
         or (public.is_workspace_member() and lower(assignee_email) = lower(public.auth_email())));
revoke all on public.comms_todos from anon;
-- Writes only through the functions below.

-- Comms adds a task, or changes one (task given).
create or replace function public.save_comms_todo(
  what text, due_at timestamptz, event uuid default null, assignee text default null, note text default '', task uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  id uuid;
  who text := nullif(lower(trim(coalesce(assignee, ''))), '');
begin
  perform private.require_comms();
  if nullif(trim(coalesce(what, '')), '') is null then
    raise exception 'Say what to post and where (e.g. Instagram story)' using errcode = '22023';
  end if;
  if due_at is null then
    raise exception 'Pick when' using errcode = '22023';
  end if;
  if event is not null and not exists (select 1 from public.events e where e.id = event and e.status not in ('dropped')) then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if who is not null and not exists (select 1 from public.role_members r where lower(r.email) = who and r.role = 'comms') then
    raise exception 'Pick someone of the Comms team' using errcode = '22023';
  end if;
  if task is null then
    insert into public.comms_todos (event_id, what, assignee_email, due_at, note)
    values (event, left(trim(what), 200), who, due_at, left(coalesce(note, ''), 1000))
    returning comms_todos.id into id;
  else
    update public.comms_todos t
    set event_id = event, what = left(trim(save_comms_todo.what), 200), assignee_email = who,
        due_at = save_comms_todo.due_at, note = left(coalesce(save_comms_todo.note, ''), 1000)
    where t.id = task
    returning t.id into id;
    if id is null then
      raise exception 'Not found' using errcode = 'P0002';
    end if;
  end if;
  return id;
end;
$$;
revoke all on function public.save_comms_todo(text, timestamptz, uuid, text, text, uuid) from public, anon;
grant execute on function public.save_comms_todo(text, timestamptz, uuid, text, text, uuid) to authenticated;

-- Tick a task off (or back on): Comms, or the person it is for.
create or replace function public.check_comms_todo(task uuid, done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.comms_todos;
begin
  select * into t from public.comms_todos where id = task for update;
  if t.id is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if not (public.has_role('comms') or (public.is_workspace_member() and lower(t.assignee_email) = lower(public.auth_email()))) then
    raise exception 'Only Comms or the person it is for ticks it off' using errcode = '42501';
  end if;
  update public.comms_todos
  set done_at = case when done then coalesce(done_at, now()) end,
      done_by = case when done then coalesce(done_by, public.auth_email()) end
  where id = task;
end;
$$;
revoke all on function public.check_comms_todo(uuid, boolean) from public, anon;
grant execute on function public.check_comms_todo(uuid, boolean) to authenticated;

create or replace function public.delete_comms_todo(task uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_comms();
  delete from public.comms_todos where id = task;
  if not found then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.delete_comms_todo(uuid) from public, anon;
grant execute on function public.delete_comms_todo(uuid) to authenticated;

-- "Reset demo data" wipes them too.
create or replace function private.staging_wipe_lists()
returns table (table_name text, action text)
language sql
immutable
set search_path = ''
as $$
  select t, 'wipe' from unnest(array[
    'activity_log', 'assignment_drop_reasons', 'assignments', 'attendance_lists', 'attendance_reports',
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
