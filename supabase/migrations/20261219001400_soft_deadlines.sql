-- ============================================================
-- MESA Events Platform – softer monthly cycle (round 2026-12-19).
--
-- The steps stay (ideas → volunteer form → allocation → roster → descriptions
-- → hand-in), but a missed description deadline no longer cancels events by
-- itself: the OC keeps getting reminders (send_oc_reminders), the event shows
-- as late to Events and Comms, and the Events team decides – cancel it, or
-- give more time. Fewer hard locks on dates:
--   * a deadline that has passed may be moved (to give everyone more time);
--   * an event may be moved before the month's description deadline – its
--     own description is then due a day before it starts.
-- ============================================================

-- 1. No automatic cancelling.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'cancel-overdue-descriptions') then
    perform cron.unschedule('cancel-overdue-descriptions');
  end if;
end;
$$;
drop function if exists public.cancel_overdue_descriptions();
drop function if exists private.cancel_overdue_descriptions();

-- 2. A passed deadline may be moved; a new one still lies ahead and before the month's first event.
create or replace function public.guard_cycle_deadlines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_start timestamptz;
  form_limit timestamptz := (new.month + 1)::timestamp at time zone 'Europe/Berlin';
  old_deadline timestamptz := case when tg_op = 'UPDATE' then old.description_deadline end;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if new.form_closes_at is distinct from (case when tg_op = 'UPDATE' then old.form_closes_at end)
     and new.form_closes_at >= form_limit then
    raise exception 'The volunteer form must close by % at the latest – the first day of the month its events take place in',
      private.berlin_label(form_limit - interval '1 minute') using errcode = '22023';
  end if;
  if new.description_deadline is distinct from old_deadline then
    if new.status <> 'confirmed' then
      raise exception 'Set the description deadline once the roster is confirmed' using errcode = '22023';
    end if;
    if new.description_deadline is not null then
      if new.description_deadline <= now() then
        raise exception 'The description deadline must lie in the future' using errcode = '22023';
      end if;
      select min(e.starts_at) into first_start from public.events e
      where e.cycle_id = new.id and e.status not in ('dropped', 'cancelled') and e.starts_at > now();
      if first_start is not null and new.description_deadline > first_start then
        raise exception 'The description deadline must be by % at the latest – when the month''s next event starts',
          private.berlin_label(first_start) using errcode = '22023';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 3. Events may move before the deadline.
drop trigger if exists guard_event_before_deadline on public.events;
drop function if exists public.guard_event_before_deadline();

-- … and their description is then due a day before they start.
create or replace function private.description_due_at(event uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.description_deadline is null or coalesce(d.status, 'missing') in ('submitted', 'approved', 'published') then null
    when d.submitted_at is null then least(c.description_deadline, e.starts_at - interval '24 hours')
    else least(
      greatest(c.description_deadline,
               coalesce((select max(r.created_at) from public.reviews r where r.event_id = e.id and r.decision = 'changes_requested'), d.submitted_at)
               + make_interval(days => coalesce((select (s.value #>> '{}')::int from public.app_settings s where s.key = 'description_fix_days'), 4))),
      e.starts_at - interval '24 hours')
  end
  from public.events e
  join public.planning_cycles c on c.id = e.cycle_id
  left join public.descriptions d on d.event_id = e.id
  where e.id = event;
$$;
