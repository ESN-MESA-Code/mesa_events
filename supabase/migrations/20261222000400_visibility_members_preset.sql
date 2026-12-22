-- ============================================================
-- MESA Events Platform – the visibility step starts on "Members only" (2026-12-22)
--
-- "Public" puts a member's name on the public website (private.public_name_ok).
-- That rests on the member's consent (privacy notice, section 4), and a consent
-- needs an active choice – so nothing is preselected for public: the three
-- settings start on "Members only", and Skip keeps them there. Members who
-- have not been through the step yet move to the new preset (their names were
-- never public: public_name_ok needs the step done). Members who completed
-- the step keep what they saw and confirmed.
-- ============================================================

alter table public.profiles
  alter column visibility_quilt set default 'members',
  alter column visibility_constellation set default 'members',
  alter column visibility_screens set default 'members';

update public.profiles
set visibility_quilt = 'members', visibility_constellation = 'members', visibility_screens = 'members'
where onboarding_completed_at is null
  and (visibility_quilt = 'public' or visibility_constellation = 'public' or visibility_screens = 'public');
