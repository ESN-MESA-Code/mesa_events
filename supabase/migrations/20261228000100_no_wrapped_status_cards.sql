-- Semester Wrapped and the old ranking are gone (2026-12-28).
--
-- * wrapped_me() and the "Your Semester Wrapped is here" messages go; Sugar
--   notes, their digest, the thank-you nudge and the participants' notes stay.
-- * leaderboard() goes: no page used it since 2026-12-13, but every member
--   could still ask the API for everybody's counts, by name.
--
-- Only functions are dropped, no data. While the previous version still runs
-- (the minutes of a release, or after a rollback) its page /wrapped answers
-- with an error; everything else in it keeps working.

drop function if exists public.leaderboard(text);
drop function if exists public.wrapped_me(text);

-- Without the Wrapped part; otherwise as in 20261213003000. Its grants stay.
create or replace function public.send_appreciation_notifications(at timestamptz default now(), members uuid[] default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (at at time zone 'Europe/Berlin')::date;
  hour int := extract(hour from at at time zone 'Europe/Berlin')::int;
  r record;
  key text;
  week_from timestamptz;
  week_to timestamptz;
  nudges int := 0;
  digests int := 0;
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

  return jsonb_build_object('nudges', nudges, 'digests', digests, 'participant_notes', waiting);
end;
$$;

-- Not sent yet: the new version has no handler for them.
delete from public.jobs where kind = 'chat.wrapped_ready' and status in ('pending', 'failed', 'dead');

-- The status of events ahead (and just over) is written again: the text becomes a card.
-- In 15 minutes, when the new version runs (as in 20261225000100).
do $$
declare e record;
begin
  for e in select id from public.events where chat_space_name is not null and starts_at > now() - interval '14 days' loop
    perform private.enqueue_chat_status(e.id);
    update public.jobs set run_after = greatest(run_after, now() + interval '15 minutes')
     where idempotency_key = 'chat.status_card:' || e.id and status = 'pending';
  end loop;
end;
$$;
