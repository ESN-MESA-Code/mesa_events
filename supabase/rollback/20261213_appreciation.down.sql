-- Rolls back the appreciation foundation (migrations 20261213000100–000600)
-- on a database that has them. Run as postgres, newest first. Drops the
-- appreciation data for good (notes, reactions, reports, feedback): export
-- first if it is to be kept.
--
-- Four earlier functions were redefined and come back from their last
-- earlier migration (re-run just that `create or replace function` block):
--   public.guard_event_update()    supabase/migrations/20261104000200_idea_partners_several_ocs.sql
--   public.set_pretix_ready(...)   supabase/migrations/20261111000100_finance_payments.sql (optional: the new one works without events.slug too)
--   public.sign_in(...)            supabase/migrations/20261028000400_attendance.sql (after dropping the new one below)
--   private.staging_wipe_lists()   supabase/migrations/20261111000100_finance_payments.sql
begin;

-- 000500 site and show mode
drop function if exists public.show_data(text, text);
drop view if exists public.site_events, public.site_notes, public.site_semester_stats, public.site_quilt;
drop function if exists private.site_event_details(uuid), private.site_events_rows(), private.site_notes_rows(), private.site_semester_stats_rows(), private.site_quilt_rows(),
  private.public_contributors(uuid), private.screen_notes(text, timestamptz, integer), private.is_site_event(public.events);
revoke all on schema private from appreciation_site;
revoke all on schema public from appreciation_site;
drop role if exists appreciation_site;

-- 000400 contributions and stats
drop function if exists public.together_data(text), public.wrapped_me(text),
  private.contributors(uuid, text, boolean), private.named_for(public.visibility_level, timestamptz, text), private.country_totals(jsonb, integer);
drop view if exists public.semester_attendance_stats, public.event_attendance_stats, public.event_contribution;
drop function if exists private.event_took_place(public.events);

-- 000300 participant feedback
select cron.unschedule('anonymise-feedback') where exists (select 1 from cron.job where jobname = 'anonymise-feedback');
drop function if exists public.feedback_anonymise(), public.event_feedback_summary(uuid), public.feedback_submit(uuid, uuid, text, smallint, text, text, uuid[], boolean, text, uuid, text),
  public.feedback_claim(uuid, uuid, uuid, text), public.feedback_event_names(uuid, text, uuid, text), public.feedback_recent_events(), public.feedback_open_events(uuid, boolean),
  private.require_feedback_flag(), private.event_oc_first_names(uuid), private.feedback_open(uuid), private.count_feedback_request(text, integer, interval);
drop table if exists public.feedback_throttle, public.event_feedback;
drop function if exists public.sign_in(uuid, text, text, text, text, text, text, text, boolean, boolean, uuid);
-- → re-create the old public.sign_in here (see above).
alter table public.participants drop column if exists attendee_key;

-- 000200 sugar (and 005000 sugar_last_sent)
drop function if exists public.sugar_last_sent();
drop function if exists public.send_sugar(text, uuid, public.app_role, boolean, boolean, uuid, text, text),
  public.sugar_board(text, text, text, timestamptz, uuid, integer), public.sugar_latest(integer), public.sugar_pending_for_me(), public.sugar_unread_count(),
  public.sugar_mark_seen(text), public.sugar_note_reactors(uuid), public.sugar_teams(), public.sugar_admin_queue(), public.sugar_hide(uuid), public.sugar_approve(uuid),
  public.sugar_decline(uuid), public.sugar_delete_own(uuid), public.sugar_react_toggle(uuid, public.sugar_reaction_kind), public.sugar_report(uuid, text),
  public.sugar_resolve_report(uuid, text), public.sugar_team_label(public.app_role), private.sugar_decide(uuid, public.sugar_status);
drop table if exists public.sugar_seen, public.sugar_reports, public.sugar_reactions, public.sugar_notes cascade;
drop function if exists private.is_canonical_svg(text), private.in_team(uuid, public.app_role), private.sugar_is_moderator();
drop type if exists public.sugar_reaction_kind, public.sugar_source, public.sugar_visibility, public.sugar_status;

-- 000100 foundation
drop trigger if exists events_keep_slug on public.events;
drop function if exists private.keep_event_slug(), private.event_slug(uuid, text, timestamptz), private.slugify(text);
-- → re-create the old public.guard_event_update() here (see above).
alter table public.events drop column if exists slug, drop column if exists public_hidden;
alter table public.event_categories drop column if exists family;
drop function if exists public.set_my_visibility(public.visibility_level, public.visibility_level, public.visibility_level), public.complete_onboarding(), public.my_visibility(),
  private.public_name_ok(public.visibility_level, timestamptz), private.first_name(text, text);
alter table public.profiles drop column if exists visibility_quilt, drop column if exists visibility_constellation,
  drop column if exists visibility_screens, drop column if exists onboarding_completed_at;
drop type if exists public.visibility_level;
drop function if exists public.semester_weeks(text), public.semester_week(text, date), public.semester_label(text), public.semester_bounds(text), public.semester_of(timestamptz),
  public.feature_enabled(text);
delete from public.app_settings where key = 'appreciation';
-- (extensions.unaccent stays: harmless, and other code may use it.)
-- → re-create the old private.staging_wipe_lists() here (see above).

commit;
