-- ============================================================
-- MESA Events Platform – fewer roles (round 2026-12-21).
--
-- * No Vice President role: the Vice President is on the Board
--   (GROUP_BOARD). Their rows become Board rows; internal events, meetings,
--   office hours and room bookings are planned by HR and the Board.
-- * No Treasurer role: Treasurer and Finance team are one role, Finance.
--   What only the Treasurer did (the final say on a big event's budget,
--   pre-approvals, reimbursement rules) is Finance's now. A budget is still
--   checked and approved by two different people.
-- * Admins (IT) read every team page, as the Board does (without the
--   Board's decisions): public.reads_every_team() takes the place of
--   public.is_board() wherever the Board only reads, and public.is_team()
--   counts admins.
--
-- Postgres cannot drop enum values, so 'treasurer' and 'vice_president'
-- stay in public.app_role, unused; a check on role_members keeps them out.
-- Mirrors lib/roles.ts.
-- ============================================================

-- People: Treasurer -> Finance, Vice President -> Board (same source; the
-- next group sync keeps them only if they are in the Finance/Board group).
insert into public.role_members (email, role, source, synced_at)
select email, case role when 'treasurer' then 'finance' else 'board' end::public.app_role, source, synced_at
from public.role_members
where role in ('treasurer', 'vice_president')
on conflict do nothing;
delete from public.role_members where role in ('treasurer', 'vice_president');
alter table public.role_members
  add constraint role_members_retired_roles check (role not in ('treasurer', 'vice_president'));

-- Sugar for the Vice President goes to the Board.
update public.sugar_notes set recipient_team = 'executive' where recipient_team = 'vice_president';
delete from public.sugar_seen where board = 'vice_president';
alter table public.sugar_notes drop constraint sugar_notes_team_check;
alter table public.sugar_notes add constraint sugar_notes_team_check
  check (recipient_team is null or recipient_team in ('executive', 'events', 'comms', 'finance', 'hr', 'admin'));
alter table public.sugar_seen drop constraint sugar_seen_board_check;
alter table public.sugar_seen add constraint sugar_seen_board_check
  check (board in ('me', 'executive', 'events', 'comms', 'finance', 'hr', 'admin'));

create or replace function public.has_role(wanted public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member()
     and exists (
       select 1 from public.role_members r
       where r.email = public.auth_email()
         and (r.role = wanted
              or (wanted = 'executive' and r.role in ('events', 'comms', 'finance', 'hr', 'board')))
     );
$$;

-- Every position sees every event, and so does IT (it reads every team page).
create or replace function public.is_team()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member()
     and exists (
       select 1 from public.role_members r
       where r.email = public.auth_email()
         and r.role in ('events', 'comms', 'finance', 'executive', 'hr', 'board', 'admin')
     );
$$;

-- What the Board reads, IT reads too.
create or replace function public.reads_every_team()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('board') or public.has_role('admin');
$$;

revoke all on function public.reads_every_team() from public;
grant execute on function public.reads_every_team() to authenticated;

create or replace function public.is_internal_planner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('hr') or public.has_role('board');
$$;

-- Function bodies: the same text with the retired roles taken out.
do $$
declare
  f record;
  def text;
  changed text;
  swaps text[][] := array[
    -- private.in_team: the Treasurer no longer counts as Finance.
    array[' or (team = ''finance'' and r.role = ''treasurer'')', ''],
    -- Chat spaces: the Board instead of the Vice President.
    array['''events'', ''comms'', ''finance'', ''treasurer'', ''executive'', ''vice_president''', '''events'', ''comms'', ''finance'', ''executive'', ''board'''],
    -- Calendar feed: board meetings for the Board instead of the Vice President.
    array['array[''executive'', ''hr'', ''vice_president'']', 'array[''executive'', ''hr'', ''board'']'],
    -- Finance decides what only the Treasurer decided.
    array['r.role = ''treasurer''', 'r.role = ''finance'''],
    array['r.role in (''treasurer'', ''board'')', 'r.role in (''finance'', ''board'')'],
    array['Only the Treasurer decides pre-approvals', 'Only Finance decides pre-approvals'],
    array['Only the Treasurer edits reimbursement rules', 'Only Finance edits reimbursement rules'],
    array['Finance has checked it – the Treasurer (or the Board) approves it now', 'Finance has checked it – someone else in Finance (or the Board) approves it now'],
    array['also by the Treasurer', 'also by Finance'],
    -- Messages and Sugar teams.
    array['HR and the Vice President', 'HR and the Board'],
    array['HR, the Vice President and the executive board', 'HR and the executive board'],
    array[', ''vice_president'']::public.app_role[]', ']::public.app_role[]'],
    array['    when ''vice_president'' then ''Vice President''' || E'\n', '']
  ];
  i int;
begin
  for f in
    select p.oid, n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname, p.proname) in (
      ('private', 'in_team'),
      ('private', 'sync_chat_after_team_change'),
      ('public', 'calendar_feed_items'),
      ('public', 'chat_space_roster'),
      ('public', 'checkin_code'),
      ('public', 'close_internal_attendance'),
      ('public', 'decide_preapproval'),
      ('public', 'mark_internal_attendance'),
      ('public', 'member_activity'),
      ('public', 'publish_policy'),
      ('public', 'review_event_budget'),
      ('public', 'sugar_team_label'),
      ('public', 'sugar_teams')
    )
  loop
    def := pg_get_functiondef(f.oid);
    changed := def;
    for i in 1 .. array_length(swaps, 1) loop
      changed := replace(changed, swaps[i][1], swaps[i][2]);
    end loop;
    if changed = def then
      raise exception 'Nothing to change in %', f.name;
    end if;
    if changed ~* 'treasurer''|vice_president' then
      raise exception 'A retired role is left in %', f.name;
    end if;
    execute changed;
  end loop;
end;
$$;

-- Where the Board only reads, IT reads too.
do $$
declare
  p record;
  using_expr text;
begin
  for p in
    select schemaname, tablename, policyname, qual from pg_policies
    where cmd = 'SELECT' and qual ilike '%is_board()%'
  loop
    using_expr := replace(p.qual, 'is_board()', 'reads_every_team()');
    execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, using_expr);
  end loop;
end;
$$;

do $$
declare
  f record;
  def text;
  changed text;
begin
  for f in
    select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname, p.proname) in (
      ('public', 'allocation_history'),
      ('public', 'comms_team'),
      ('public', 'cycle_responses'),
      ('public', 'cycle_signups'),
      ('public', 'event_feedback_summary')
    )
  loop
    def := pg_get_functiondef(f.oid);
    changed := replace(def, 'public.is_board()', 'public.reads_every_team()');
    if changed = def then
      raise exception 'No Board check in %', f.proname;
    end if;
    execute changed;
  end loop;
end;
$$;
