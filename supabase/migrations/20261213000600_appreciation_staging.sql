-- ============================================================
-- MESA Events Platform – "Reset demo data" knows the appreciation tables
-- (2026-12-13). Notes, reactions, reports, seen markers, feedback and the
-- feedback rate limits are wiped with the events; the members' visibility
-- settings stay with their profiles.
--
-- down: supabase/rollback/20261213_appreciation.down.sql (all six, newest first)
-- ============================================================

create or replace function private.staging_wipe_lists()
returns table (table_name text, action text)
language sql
immutable
set search_path = ''
as $$
  select t, 'wipe' from unnest(array[
    'account_balances', 'activity_log', 'advertising_pictures', 'assignment_drop_reasons', 'assignments', 'attendance_lists', 'attendance_reports',
    'budget_lines', 'calendar_feeds',
    'cancellation_requests', 'cash_box_changes', 'cash_boxes', 'cash_reports', 'description_versions', 'descriptions',
    'esn_access_tokens', 'esn_uploads', 'event_chat_members', 'event_feedback', 'event_formats', 'event_ideas', 'event_photo_folders',
    'event_reports', 'event_series', 'event_stats', 'events', 'fake_chat_members', 'fake_chat_messages',
    'fake_chat_spaces', 'fake_directory_members', 'fake_drive_files', 'fake_drive_folders',
    'fake_telegram_messages', 'feedback_throttle', 'finance_entries', 'idea_partners', 'internal_attendance', 'internal_event_people', 'internal_events', 'jobs',
    'participants', 'payment_imports', 'payment_links', 'payments', 'payout_batches', 'payout_details', 'planning_cycles', 'preapprovals',
    'pretix_orders', 'profile_payout_details', 'publication_post_events', 'publication_posts', 'receipts',
    'reimbursements', 'reviews', 'sugar_notes', 'sugar_reactions', 'sugar_reports', 'sugar_seen',
    'trip_budgets', 'volunteer_blacklist', 'volunteer_choices', 'volunteer_responses'
  ]) as t
  union all
  -- reimbursement_policies/rules: versions after the first are removed;
  -- role_members: demo members' rows are removed.
  select t, 'keep' from unnest(array[
    'app_settings', 'event_categories', 'finance_categories', 'internal_kind_settings', 'organiser_acknowledgements', 'profiles',
    'publication_channels', 'reimbursement_policies', 'reimbursement_rules', 'role_members'
  ]) as t;
$$;
revoke all on function private.staging_wipe_lists() from public, anon, authenticated;
