-- ============================================================
-- MESA Events Platform – each month's own dates (2026-12-22)
--
-- The timeline (20261102000100: ideas by the 7th, form 10th–15th,
-- descriptions by the 20th of the month before) is now only the usual days.
-- Some months deviate, so planning a month starts with a "Dates" step: the
-- Events team checks the four dates, prefilled with the usual days, changes
-- what this month needs and confirms them (set_cycle_dates).
-- * planning_cycles.ideas_due_at, form_opens_at, form_due_at,
--   descriptions_due_at: the month's own dates (null = the usual day);
--   dates_set_at / dates_set_by: when the step was done.
-- * public.cycle_timeline(month) prefers the month's own dates, so the idea
--   deadline, the form opening by itself, its closing, the default
--   description deadline and its reminder all follow them.
-- * The dates can be changed while the month is still planning; once the
--   form is open its closing (Volunteer form tab) and later the description
--   deadline (Descriptions tab) are changed where they were before.
-- * Months already past planning count as done; months still planning show
--   the step until someone confirms their dates.
-- ============================================================

alter table public.planning_cycles
  add column ideas_due_at        timestamptz,
  add column form_opens_at       timestamptz,
  add column form_due_at         timestamptz,
  add column descriptions_due_at timestamptz,
  add column dates_set_at        timestamptz,
  add column dates_set_by        text;

comment on column public.planning_cycles.ideas_due_at is 'The month''s own last moment for ideas (null = the usual day, app_settings.cycle_timeline).';
comment on column public.planning_cycles.form_opens_at is 'When the volunteer form opens by itself (null = the usual day).';
comment on column public.planning_cycles.form_due_at is 'When the volunteer form is planned to close (null = the usual day); copied to form_closes_at when it opens.';
comment on column public.planning_cycles.descriptions_due_at is 'The planned description deadline (null = the usual day); becomes description_deadline when the roster is confirmed.';
comment on column public.planning_cycles.dates_set_at is 'When the Events team confirmed the month''s dates (the "Dates" step).';

update public.planning_cycles set dates_set_at = coalesce(updated_at, now()), dates_set_by = 'migration' where status <> 'planning';

-- The instants of the cycle for `month` (its first day): the month's own dates, else the usual days.
create or replace function public.cycle_timeline(month date)
returns table (ideas_due timestamptz, form_opens timestamptz, form_closes timestamptz, descriptions_due timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select coalesce((select s.value from public.app_settings s where s.key = 'cycle_timeline'),
                    '{"ideas_due": 7, "form_opens": 10, "form_closes": 15, "descriptions_due": 20}') as v,
           (date_trunc('month', $1) - interval '1 month')::date as planned_in
  ),
  c as (
    select pc.ideas_due_at, pc.form_opens_at, pc.form_due_at, pc.descriptions_due_at
    from public.planning_cycles pc where pc.month = date_trunc('month', $1)::date
  )
  select coalesce(c.ideas_due_at, (d.planned_in + (d.v ->> 'ideas_due')::int - 1 + time '23:59') at time zone 'Europe/Berlin'),
         coalesce(c.form_opens_at, (d.planned_in + (d.v ->> 'form_opens')::int - 1 + time '09:00') at time zone 'Europe/Berlin'),
         coalesce(c.form_due_at, (d.planned_in + (d.v ->> 'form_closes')::int - 1 + time '23:59') at time zone 'Europe/Berlin'),
         coalesce(c.descriptions_due_at, (d.planned_in + (d.v ->> 'descriptions_due')::int - 1 + time '23:59') at time zone 'Europe/Berlin')
  from d left join c on true;
$$;
revoke all on function public.cycle_timeline(date) from public, anon;
grant execute on function public.cycle_timeline(date) to authenticated;

-- The Events team sets (or confirms) the month's dates while it is planning.
create or replace function public.set_cycle_dates(cycle uuid, ideas_due timestamptz, form_opens timestamptz, form_closes timestamptz, descriptions_due timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.planning_cycles%rowtype;
  month_start timestamptz;
begin
  if not public.has_role('events') then
    raise exception 'Only the Events team sets a month''s dates' using errcode = '42501';
  end if;
  select * into c from public.planning_cycles where id = cycle for update;
  if not found then
    raise exception 'No such month' using errcode = 'P0002';
  end if;
  if c.status <> 'planning' then
    raise exception 'The volunteer form has opened – change its closing on the Volunteer form tab and the description deadline on the Descriptions tab'
      using errcode = '22023';
  end if;
  if ideas_due is null or form_opens is null or form_closes is null or descriptions_due is null then
    raise exception 'Set all four dates' using errcode = '22023';
  end if;
  if not (ideas_due <= form_opens and form_opens < form_closes and form_closes < descriptions_due) then
    raise exception 'The dates must follow each other: ideas, form opens, form closes, descriptions' using errcode = '22023';
  end if;
  month_start := c.month::timestamp at time zone 'Europe/Berlin';
  if form_closes >= month_start or descriptions_due > month_start then
    raise exception 'The form must close and the descriptions be due before % – the month its events take place in',
      private.berlin_label(month_start) using errcode = '22023';
  end if;
  update public.planning_cycles
  set ideas_due_at = ideas_due, form_opens_at = form_opens, form_due_at = form_closes, descriptions_due_at = descriptions_due,
      dates_set_at = now(), dates_set_by = public.auth_email()
  where id = cycle;
  perform private.log('planning_cycles', cycle::text, 'dates_set', null, cycle,
    jsonb_build_object('ideas_due', ideas_due, 'form_opens', form_opens, 'form_closes', form_closes, 'descriptions_due', descriptions_due));
end;
$$;
revoke all on function public.set_cycle_dates(uuid, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.set_cycle_dates(uuid, timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;
