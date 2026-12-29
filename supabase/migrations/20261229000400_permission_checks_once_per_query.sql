-- Who is asking is looked up once per query, not once per row (2026-12-29).
--
-- The read policies called is_team(), is_workspace_member(), has_role(…) and
-- auth.uid() for every row. With the imported events and series (316 and
-- 216) that was most of a page's time. Inside "(select …)" Postgres runs
-- them once and reuses the answer. Who may read what stays the same.
--
-- Three rules are also put in another order or written out, with the same
-- meaning, so the check that has to look at the row's event comes last:
--   events        can_read_event(id), written out: team, on the calendar, staff
--   descriptions  published ones before the staff check
--   playbooks and workspaces: teams before can_read_event()

alter policy "Log entries by what they describe" on public.activity_log
  using ( CASE WHEN (entity = 'reimbursements'::text) THEN ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team())) ELSE ((select public.has_role('events'::public.app_role)) OR (select public.reads_every_team()) OR (select public.has_role('admin'::public.app_role)) OR ((entity = ANY (ARRAY['esn_uploads'::text, 'publication_posts'::text])) AND (select public.has_role('comms'::public.app_role))) OR ((event_id IS NOT NULL) AND (entity = ANY (ARRAY['events'::text, 'assignments'::text, 'descriptions'::text, 'reviews'::text, 'attendance_lists'::text, 'event_photo_folders'::text, 'event_reports'::text, 'publication_posts'::text])) AND public.is_event_staff(event_id))) END);
alter policy "Admins read all feedback, members their own" on public.app_feedback
  using ((select public.has_role('admin'::public.app_role)) OR ((select public.is_workspace_member()) AND (profile_id = (select auth.uid()))));
alter policy "Members read settings" on public.app_settings
  using ((select public.is_workspace_member()));
alter policy "The event's OC and the Events team read drop-out reasons" on public.assignment_drop_reasons
  using ((select public.has_role('events'::public.app_role)) OR public.is_event_oc(event_id));
alter policy "Members read published rosters, teams all, everyone their own" on public.assignments
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (profile_id = (select auth.uid()))) OR (public.can_read_event(event_id) AND public.roster_published(event_id)));
alter policy "Staff and teams read lists" on public.attendance_lists
  using ((select public.is_team()) OR public.is_event_staff(event_id));
alter policy "The event's OC, the Events team, HR and the board read attendan" on public.attendance_reports
  using ((select public.has_role('events'::public.app_role)) OR (select public.has_role('hr'::public.app_role)) OR (select public.has_role('executive'::public.app_role)) OR public.is_event_oc(event_id));
alter policy "Admins and the Board read backup runs" on public.backup_runs
  using ((select public.has_role('admin'::public.app_role)) OR (select public.has_role('board'::public.app_role)));
alter policy "The team reads answers, members their own" on public.big_event_applications
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (profile_id = (select auth.uid()))));
alter policy "The team reads calls, members the ones for them" on public.big_event_calls
  using ((select public.is_team()) OR public.may_answer_big_call(event_id));
alter policy "The team reads invites, members their own" on public.big_event_invites
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (profile_id = (select auth.uid()))));
alter policy "Members see their own calendar feed" on public.calendar_feeds
  using ((select public.is_workspace_member()) AND (profile_id = (select auth.uid())));
alter policy "Teams and the event's staff read the requests" on public.cancellation_requests
  using ((select public.is_team()) OR public.is_event_staff(event_id));
alter policy "Finance and executives read cash box changes" on public.cash_box_changes
  using ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team()));
alter policy "Members read the cash boxes" on public.cash_boxes
  using ((select public.is_workspace_member()));
alter policy "Finance, executives, the staff and their planners read cash rep" on public.cash_reports
  using ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team()) OR ((event_id IS NOT NULL) AND (public.is_event_staff(event_id) OR (select public.has_role('events'::public.app_role)))) OR ((internal_event_id IS NOT NULL) AND (public.is_internal_staff(internal_event_id) OR (select public.is_internal_planner()))));
alter policy "Comms, Events, the Board and the assignee read to-dos" on public.comms_todos
  using ((select public.has_role('comms'::public.app_role)) OR (select public.has_role('events'::public.app_role)) OR (select public.reads_every_team()) OR ((select public.is_workspace_member()) AND (lower(assignee_email) = lower((select public.auth_email())))));
alter policy "Staff and teams read versions" on public.description_versions
  using ((select public.is_team()) OR public.is_event_staff(event_id));
alter policy "Staff and teams read descriptions, members published ones" on public.descriptions
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (published_at IS NOT NULL)) OR public.is_event_staff(event_id));
alter policy "Members read series" on public.drive_series
  using ((select public.is_workspace_member()));
alter policy "Members see their own tokens" on public.esn_access_tokens
  using ((select public.is_workspace_member()) AND (profile_id = (select auth.uid())));
alter policy "Comms, Events and executives read ESN uploads" on public.esn_uploads
  using ((select public.has_role('comms'::public.app_role)) OR (select public.has_role('events'::public.app_role)) OR (select public.has_role('executive'::public.app_role)));
alter policy "The OC and the executive board read budgets" on public.event_budgets
  using ((select public.is_team()) OR public.is_event_oc(event_id));
alter policy "Members read categories" on public.event_categories
  using ((select public.is_workspace_member()));
alter policy "Members read formats" on public.event_formats
  using ((select public.is_workspace_member()));
alter policy "Members read their ideas, teams all" on public.event_ideas
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (proposer_id = (select auth.uid()))));
alter policy "Partners read their ideas" on public.event_ideas
  using ((select public.is_workspace_member()) AND public.is_idea_partner(id));
alter policy "Staff and teams see the photo folder" on public.event_photo_folders
  using ((select public.is_team()) OR public.is_event_staff(event_id));
alter policy "Who reads the event reads its playbook" on public.event_playbooks
  using ((select public.is_team()) OR public.can_read_event(event_id));
alter policy "Staff and teams read the event report" on public.event_reports
  using ((select public.is_team()) OR public.is_event_staff(event_id));
alter policy "Events and Comms read the decisions" on public.event_series_text_decisions
  using ((select public.has_role('events'::public.app_role)) OR (select public.has_role('comms'::public.app_role)));
alter policy "Members read the texts of the series" on public.event_series_texts
  using ((select public.is_workspace_member()));
alter policy "Members read series" on public.event_series
  using ((select public.is_workspace_member()));
alter policy "Who reads the event reads its workspace" on public.event_workspaces
  using ((select public.is_team()) OR public.can_read_event(event_id));
alter policy "Members read calendar events, teams and staff all" on public.events
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (status = ANY (ARRAY['scheduled'::public.event_status, 'understaffed'::public.event_status, 'confirmed'::public.event_status, 'cancelled'::public.event_status, 'completed'::public.event_status]))) OR public.is_event_staff(id));
alter policy "Members read their own Google calendar" on public.google_calendars
  using ((select public.is_workspace_member()) AND (profile_id = (select auth.uid())));
alter policy "Partners, the proposer and teams read partners" on public.idea_partners
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND ((profile_id = (select auth.uid())) OR public.is_idea_proposer(idea_id))));
alter policy "Members read their own check-ins, planners and the board all" on public.internal_attendance
  using ((profile_id = (select auth.uid())) OR (select public.is_internal_planner()) OR (select public.has_role('executive'::public.app_role)));
alter policy "Members read internal events, board meetings the executive boar" on public.internal_events
  using ((select public.is_workspace_member()) AND ((kind <> 'board_meeting'::public.internal_kind) OR (select public.sees_board_meetings())));
alter policy "Members read internal kind settings" on public.internal_kind_settings
  using ((select public.is_workspace_member()));
alter policy "Admins read jobs" on public.jobs
  using ((select public.has_role('admin'::public.app_role)));
alter policy "Members read their own acknowledgements" on public.organiser_acknowledgements
  using (email = (select public.auth_email()));
alter policy "Organisers read open lists, executives all lists" on public.participants
  using ((select public.reads_every_team()) OR (public.is_list_organiser(event_id) AND public.event_list_open(event_id)));
alter policy "Finance and executives read batches" on public.payout_batches
  using ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team()));
alter policy "Finance and the claimant read payout details" on public.payout_details
  using ((select public.has_role('finance'::public.app_role)) OR (EXISTS ( SELECT 1 FROM public.reimbursements r WHERE ((r.id = payout_details.reimbursement_id) AND (r.claimant_id = (select auth.uid())) AND (select public.is_workspace_member())))));
alter policy "Members read cycles past planning, teams all" on public.planning_cycles
  using ((select public.is_team()) OR ((select public.is_workspace_member()) AND (status <> 'planning'::public.cycle_status)));
alter policy "Finance, executives and the requester read pre-approvals" on public.preapprovals
  using ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team()) OR ((select public.is_workspace_member()) AND (requester_id = (select auth.uid()))));
alter policy "Members read their own payout details" on public.profile_payout_details
  using ((select public.is_workspace_member()) AND (profile_id = (select auth.uid())));
alter policy "Members read profiles" on public.profiles
  using ((select public.is_workspace_member()));
alter policy "Finance, executives and the claimant read receipts" on public.receipts
  using ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team()) OR ((select public.is_workspace_member()) AND (claimant_id = (select auth.uid()))));
alter policy "Members read policies" on public.reimbursement_policies
  using ((select public.is_workspace_member()));
alter policy "Members read rules" on public.reimbursement_rules
  using ((select public.is_workspace_member()));
alter policy "Finance, executives and the claimant read claims" on public.reimbursements
  using ((select public.has_role('finance'::public.app_role)) OR (select public.reads_every_team()) OR ((select public.is_workspace_member()) AND (claimant_id = (select auth.uid()))));
alter policy "Staff and teams read reviews" on public.reviews
  using ((select public.is_team()) OR public.is_event_staff(event_id));
alter policy "Members read their own roles, admins all" on public.role_members
  using (((email = (select public.auth_email())) AND (select public.is_workspace_member())) OR (select public.has_role('admin'::public.app_role)));
alter policy "Staff, positions and HR read room requests" on public.room_requests
  using ((select public.is_team()) OR (select public.is_internal_planner()) OR public.is_event_staff(event_id));
alter policy "Admins read the website access" on public.site_access
  using ((select public.has_role('admin'::public.app_role)));
alter policy "The Events team, HR and the executive board read the blacklist" on public.volunteer_blacklist
  using ((select public.has_role('events'::public.app_role)) OR (select public.has_role('hr'::public.app_role)) OR (select public.has_role('executive'::public.app_role)));
alter policy "Volunteers read their choices, Events and executives all" on public.volunteer_choices
  using ((select public.has_role('events'::public.app_role)) OR (select public.reads_every_team()) OR (EXISTS ( SELECT 1 FROM public.volunteer_responses r WHERE ((r.id = volunteer_choices.response_id) AND (r.profile_id = (select auth.uid())) AND (select public.is_workspace_member())))));
alter policy "Volunteers read their response, Events and executives all" on public.volunteer_responses
  using ((select public.has_role('events'::public.app_role)) OR (select public.reads_every_team()) OR ((select public.is_workspace_member()) AND (profile_id = (select auth.uid()))));
