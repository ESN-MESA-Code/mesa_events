-- ============================================================
-- The attendee key: opt-in and deleted after the semester (2026-12-14)
--
-- The key is stored on the participant's device only with their consent
-- (an unticked checkbox at check-in, or "Remember this browser" on
-- /feedback – components/attendance/AttendanceForm.tsx,
-- components/feedback/EventPicker.tsx). On the server it is kept only as
-- long as it serves the feedback and the semester's "about N different
-- people": feedback_anonymise() (daily) now also deletes it from the
-- sign-ins of events of earlier semesters that are closed for feedback.
-- See docs/DECISIONS.md ("2026-12-14 – The attendee key: opt-in").
--
-- down: re-create public.feedback_anonymise() from
-- 20261213000300_appreciation_feedback.sql.
-- ============================================================

create or replace function public.feedback_anonymise()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.event_feedback f set participant_id = null, attendee_key = null, anonymised_at = now()
  from public.events e
  where e.id = f.event_id and f.anonymised_at is null
    and public.semester_of(e.starts_at) <> public.semester_of(now())
    and coalesce(e.ends_at, e.starts_at) + interval '7 days' < now();
  get diagnostics n = row_count;
  update public.sugar_notes s set author_participant_id = null
  where s.source = 'participant' and s.author_participant_id is not null and s.semester <> public.semester_of(now())
    and s.created_at < now() - interval '7 days';
  -- The key itself, from the sign-ins (the names stay until the list's own deletion).
  update public.participants p set attendee_key = null
  from public.events e
  where e.id = p.event_id and p.attendee_key is not null
    and public.semester_of(e.starts_at) <> public.semester_of(now())
    and coalesce(e.ends_at, e.starts_at) + interval '7 days' < now();
  return n;
end;
$$;

revoke all on function public.feedback_anonymise() from public, anon, authenticated;
grant execute on function public.feedback_anonymise() to service_role;
