-- The Team dashboard's attendance view (round 2026-12-19): every position of
-- the executive board (Events, Comms, Finance, HR, the Vice President) and
-- the Board sees per event how many came and the counted answers of the
-- attendance list – university, programme, nationality, ESNcard – which
-- MESA needs for funding applications. Only counts (public.event_stats),
-- never names. Lists still open are left out (their answers are not final,
-- as in public.event_summary()).
create or replace function public.attendance_overview(from_date date, to_date date)
returns table (
  event_id uuid,
  title text,
  starts_at timestamptz,
  event_type text,
  signins integer,
  answers jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_role('executive') then
    raise exception 'The executive board only' using errcode = '42501';
  end if;
  if to_date < from_date or to_date - from_date > 800 then
    raise exception 'Pick a period of at most two years' using errcode = '22023';
  end if;
  return query
  select e.id, e.title, e.starts_at, e.type::text,
         (select count(*)::integer from public.participants p where p.event_id = e.id),
         coalesce((
           select jsonb_object_agg(q.question, q.answers)
           from (
             select s.question, jsonb_object_agg(s.answer, s.total) as answers
             from public.event_stats s where s.event_id = e.id group by s.question
           ) q
         ), '{}'::jsonb)
  from public.events e
  join public.attendance_lists l on l.event_id = e.id
  where e.starts_at >= (from_date::timestamp at time zone 'Europe/Berlin')
    and e.starts_at < ((to_date + 1)::timestamp at time zone 'Europe/Berlin')
    and not public.event_list_open(e.id)
  order by e.starts_at desc;
end;
$$;
revoke all on function public.attendance_overview(date, date) from public;
grant execute on function public.attendance_overview(date, date) to authenticated;
