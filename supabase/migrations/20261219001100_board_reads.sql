-- The Board reads everything; the executive board shares what spans the
-- positions (round 2026-12-19).
--
-- Since 20261219000200 every position (Events, Comms, Finance, Treasurer,
-- HR, Vice President) counts as executive board in public.has_role(
-- 'executive'). Before, 'executive' was the group that read every team's
-- data – claims, cash, payouts, volunteers' answers, posts, the log, the
-- names on closed attendance lists. That right moves to the Board
-- (public.is_board()); the executive board keeps what is shared across
-- positions: the Team dashboard (member activity, reliability and the
-- blacklist, attendance counts), the internal check-ins, the ESN
-- Activities uploads and the board meetings.
--
-- Each policy and function below is re-created from its current definition
-- with only the executive check replaced, so nothing else changes.

do $$
declare
  p record;
  using_expr text;
begin
  for p in
    select schemaname, tablename, policyname, qual
    from pg_policies
    where (schemaname, tablename, policyname) in (
      ('public', 'activity_log', 'Log entries by what they describe'),
      ('public', 'advertising_pictures', 'Comms, Events and executives read the default pictures'),
      ('storage', 'objects', 'Comms, Events and executives see advertising pictures'),
      ('public', 'cash_box_changes', 'Finance and executives read cash box changes'),
      ('public', 'cash_reports', 'Finance, executives, the staff and their planners read cash rep'),
      ('public', 'participants', 'Organisers read open lists, executives all lists'),
      ('public', 'payout_batches', 'Finance and executives read batches'),
      ('public', 'preapprovals', 'Finance, executives and the requester read pre-approvals'),
      ('public', 'publication_post_events', 'Comms, Events and executives read post events'),
      ('public', 'publication_posts', 'Comms, Events and executives read posts'),
      ('public', 'receipts', 'Finance, executives and the claimant read receipts'),
      ('public', 'reimbursements', 'Finance, executives and the claimant read claims'),
      ('public', 'trip_budgets', 'Finance, executives and the trip''s staff read its budget'),
      ('public', 'volunteer_choices', 'Volunteers read their choices, Events and executives all'),
      ('public', 'volunteer_responses', 'Volunteers read their response, Events and executives all')
    )
  loop
    using_expr := replace(replace(p.qual, 'has_role(''executive''::app_role)', 'public.is_board()'), 'is_executive()', 'public.is_board()');
    if using_expr = p.qual then
      raise exception 'No executive check in policy "%" on %.%', p.policyname, p.schemaname, p.tablename;
    end if;
    execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, using_expr);
  end loop;
  if (select count(*) from pg_policies where qual ilike '%is_board()%') < 15 then
    raise exception 'Not every policy was changed';
  end if;
end;
$$;

-- Functions: the same swap in their bodies.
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
      ('public', 'event_feedback_summary'),
      ('private', 'sugar_is_moderator')
    )
  loop
    def := pg_get_functiondef(f.oid);
    changed := replace(replace(def, 'public.has_role(''executive'')', 'public.is_board()'), 'public.is_executive()', 'public.is_board()');
    if changed = def then
      raise exception 'No executive check in %', f.proname;
    end if;
    execute changed;
  end loop;
end;
$$;

comment on function public.is_board() is
  'The Board (GROUP_BOARD): reads every team''s data. The executive board (public.has_role(''executive'')) – every position – shares the Team dashboard, ESN Activities and board meetings (round 2026-12-19).';
