-- The first hand-in reminder comes two days after the event (final review 2026-12-26).
--
-- With one day it arrived within a quarter of an hour of the request for photos,
-- the morning after the event: two messages asking for much the same. An Admin
-- who chose other days keeps them.
update public.app_settings
set value = jsonb_set(value, '{handin_days_after}', '2')
where key = 'oc_reminders'
  and value = '{"description_days_before": 3, "description_every_days": 1, "handin_days_after": 1, "handin_every_days": 3, "handin_max": 3}'::jsonb;
