-- ============================================================
-- MESA Events Platform – Semester Quilt, Constellation, show mode and
-- Wrapped: what the screens need on top of the data layer (2026-12-13,
-- M3/M4 UI, migration 20261213000400 / 000500 unchanged).
--
-- * together_details(semester): per event of together_data() its end
--   (a "29–30 Nov" date), how many of its check-ins came back to another
--   event (brighter stardust) and which countries its people came from
--   (codes only, the Constellation's countries strip). Members only,
--   totals only: no names, keys or rows per person.
-- * send_appreciation_notifications(at): the appreciation's Chat direct
--   messages, as jobs of the existing queue (pg_cron every 15 minutes):
--     chat.thank_nudge     "Want to thank someone from <event>?" to its OC
--                          and helpers the day after the event, at most one
--                          per member and Berlin day (key per member + day),
--                          and one per member and event;
--     chat.sugar_digest    Sunday from 18:00 Berlin: how many notes landed on
--                          the member's board this week (no note text);
--     chat.wrapped_ready   "Your Semester Wrapped is here." once per member
--                          and semester, from the day Wrapped opens;
--     chat.participant_notes  participants' thank-yous waiting for the
--                          event's OC (once per event and day, only when new
--                          ones came in since the last message).
--   Nudges, Wrapped and participant notes only between 10:00 and 20:00
--   Berlin time; nothing while the appreciation switch is off. `members`
--   limits it to some members (tests). The handlers (lib/jobs/appreciation.ts)
--   count again when they run and skip what no longer applies.
--
-- Additive and idempotent (create or replace, unschedule before schedule).
-- down: drop function public.together_details(text);
--       drop function public.send_appreciation_notifications(timestamptz, uuid[]);
--       select cron.unschedule('appreciation-notifications');
-- ============================================================

-- ── Details of the Quilt's events ───────────────────────────────────────────
create or replace function public.together_details(semester text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sem text := coalesce(semester, public.semester_of(now()));
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if sem !~ '^[0-9]{4}-[12]$' then
    raise exception 'Not a semester: %', sem using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id,
      'ends_at', e.ends_at,
      'returning', coalesce(st.returning_attendees, 0),
      'country_codes', coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(coalesce(st.countries, '{}'::jsonb)) k), '[]'::jsonb)
    ) order by e.starts_at, e.id)
    from public.events e
    left join public.event_attendance_stats st on st.event_id = e.id
    where private.event_took_place(e) and public.semester_of(e.starts_at) = sem
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.together_details(text) from public, anon;
grant execute on function public.together_details(text) to authenticated;

-- ── Notifications ───────────────────────────────────────────────────────────
create or replace function public.send_appreciation_notifications(at timestamptz default now(), members uuid[] default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (at at time zone 'Europe/Berlin')::date;
  hour int := extract(hour from at at time zone 'Europe/Berlin')::int;
  sem text := public.semester_of(at);
  b record;
  r record;
  key text;
  week_from timestamptz;
  week_to timestamptz;
  nudges int := 0;
  digests int := 0;
  wrapped int := 0;
  waiting int := 0;
begin
  if not public.feature_enabled('appreciation') then
    return jsonb_build_object('off', true);
  end if;

  if hour >= 10 and hour < 20 then
    -- Post-event nudges: the day after (or, if missed, two days after) an
    -- event that took place, to its OC and helpers. One per member and day:
    -- the most recent event wins, an older one may follow the next day.
    for r in
      select distinct on (c.profile_id) c.profile_id, c.event_id
      from public.event_contribution c
      join public.events e on e.id = c.event_id
      where e.starts_at <= at
        and (coalesce(e.ends_at, e.starts_at) at time zone 'Europe/Berlin')::date between today - 2 and today - 1
        and (members is null or c.profile_id = any (members))
        and not exists (select 1 from public.jobs j
                        where j.kind = 'chat.thank_nudge' and j.event_id = c.event_id and j.payload ->> 'profile_id' = c.profile_id::text)
        and not exists (select 1 from public.jobs j where j.idempotency_key = 'chat.thank_nudge:' || c.profile_id || ':' || today)
      order by c.profile_id, coalesce(e.ends_at, e.starts_at) desc, e.id
    loop
      key := 'chat.thank_nudge:' || r.profile_id || ':' || today;
      perform private.enqueue_job('chat.thank_nudge', jsonb_build_object('profile_id', r.profile_id, 'event_id', r.event_id), key, r.event_id);
      nudges := nudges + 1;
    end loop;

    -- Semester Wrapped is here: once per member and semester, for everyone
    -- with something on their card.
    select * into b from public.semester_bounds(sem);
    if today >= b.ends_on - 13 then
      for r in
        select p.id
        from public.profiles p
        where (members is null or p.id = any (members))
          and (exists (select 1 from public.event_contribution c where c.profile_id = p.id and c.semester = sem and c.starts_at <= at)
               or exists (select 1 from public.sugar_notes n where n.recipient_member_id = p.id and n.semester = sem and n.status = 'visible'))
          and not exists (select 1 from public.jobs j where j.idempotency_key = 'chat.wrapped_ready:' || p.id || ':' || sem)
      loop
        perform private.enqueue_job('chat.wrapped_ready', jsonb_build_object('profile_id', r.id, 'semester', sem), 'chat.wrapped_ready:' || r.id || ':' || sem);
        wrapped := wrapped + 1;
      end loop;
    end if;

    -- Participants' thank-yous waiting for the OC: once per event and day,
    -- and only when one came in since the last message about the event.
    for r in
      select n.event_id
      from public.sugar_notes n
      where n.source = 'participant' and n.status = 'pending' and n.event_id is not null
        and (members is null or exists (select 1 from public.assignments a
                                        where a.event_id = n.event_id and a.role = 'oc' and a.status = 'active' and a.profile_id = any (members)))
        and n.created_at > coalesce((select max(j.created_at) from public.jobs j where j.kind = 'chat.participant_notes' and j.event_id = n.event_id), '-infinity')
        and n.created_at <= at
      group by n.event_id
    loop
      key := 'chat.participant_notes:' || r.event_id || ':' || today;
      continue when exists (select 1 from public.jobs j where j.idempotency_key = key);
      perform private.enqueue_job('chat.participant_notes', jsonb_build_object('event_id', r.event_id), key, r.event_id);
      waiting := waiting + 1;
    end loop;
  end if;

  -- The weekly digest: Sunday from 18:00 Berlin, the notes of the week
  -- before (Sunday 18:00 to Sunday 18:00) on the member's own board.
  if extract(isodow from today) = 7 and hour >= 18 then
    week_to := (today::timestamp + time '18:00') at time zone 'Europe/Berlin';
    week_from := week_to - interval '7 days';
    for r in
      select n.recipient_member_id as profile_id
      from public.sugar_notes n
      where n.recipient_member_id is not null and n.status = 'visible'
        and n.created_at >= week_from and n.created_at < week_to
        and (n.source <> 'member' or n.author_member_id is distinct from n.recipient_member_id)
        and (members is null or n.recipient_member_id = any (members))
      group by n.recipient_member_id
    loop
      key := 'chat.sugar_digest:' || r.profile_id || ':' || today;
      continue when exists (select 1 from public.jobs j where j.idempotency_key = key);
      perform private.enqueue_job('chat.sugar_digest',
        jsonb_build_object('profile_id', r.profile_id, 'since', week_from, 'until', week_to), key);
      digests := digests + 1;
    end loop;
  end if;

  return jsonb_build_object('nudges', nudges, 'digests', digests, 'wrapped', wrapped, 'participant_notes', waiting);
end;
$$;
revoke all on function public.send_appreciation_notifications(timestamptz, uuid[]) from public, anon, authenticated;
grant execute on function public.send_appreciation_notifications(timestamptz, uuid[]) to service_role;

select cron.unschedule('appreciation-notifications') where exists (select 1 from cron.job where jobname = 'appreciation-notifications');
select cron.schedule('appreciation-notifications', '*/15 * * * *', 'select public.send_appreciation_notifications()');
