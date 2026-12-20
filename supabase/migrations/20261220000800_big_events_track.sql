-- ============================================================
-- MESA Events Platform – weekend trips and special events have a track of
-- their own (round 2026-12-20).
--
-- Nobody proposes them in the month's ideas and they are not in the
-- monthly volunteer form: the Events team adds them whenever it plans one
-- (often months ahead) and handpicks their OCs and helpers. What they share
-- with every event – the event page, description, Comms review, Chat
-- space, attendance, cash, hand-in – stays as it is. What differs:
-- * Made outside the month's schedule (no planning cycle); "draft" until
--   the Events team puts it on the calendar, "confirmed" when it says the
--   team is complete (that asks for the Chat space).
-- * A call for OCs and helpers, per event: open to every member or only to
--   the people the Events team invites (its call). Members say they would
--   like to help, with a note; the Events team picks. Or it assigns people
--   directly, as on the roster.
-- * The description deadline is the event's own (events.description_deadline),
--   set by the Events team, instead of the month's.
-- * The budget lists its costs (each may say by when it is paid – a deposit)
--   and is approved in two steps by two people: Finance checks it, then the
--   Treasurer (or the Board) approves.
-- ============================================================

-- Weekend trips and special events (also those an older month's schedule made).
create or replace function private.is_big_event(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.events e where e.id = event and e.type in ('special', 'weekend_trip'));
$$;
revoke all on function private.is_big_event(uuid) from public, anon, authenticated;

-- ── The event's own description deadline ────────────────────────────────────
alter table public.events add column description_deadline timestamptz;
comment on column public.events.description_deadline is
  'When the description is due, when it is not the month''s (big events, round 2026-12-20). Set by the Events team.';

create or replace function public.guard_event_own_deadline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated'
     or coalesce(current_setting('mesa.system_update', true), '') = 'on'
     or public.has_role('events') then
    return new;
  end if;
  if new.description_deadline is distinct from old.description_deadline then
    raise exception 'Only the Events team sets the deadline' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger events_guard_own_deadline before update on public.events for each row execute function public.guard_event_own_deadline();

-- ── The call for OCs and helpers ────────────────────────────────────────────
create table public.big_event_calls (
  event_id    uuid primary key references public.events (id) on delete cascade,
  -- 'everyone': every member sees it and may answer; 'invited': only the people invited.
  audience    text not null default 'everyone' constraint big_event_calls_audience_check check (audience in ('everyone', 'invited')),
  message     text not null default '' constraint big_event_calls_message_check check (length(message) <= 2000),
  -- Answers until then (null: until the Events team closes it).
  closes_at   timestamptz,
  opened_at   timestamptz not null default now(),
  opened_by   text default public.auth_email(),
  closed_at   timestamptz
);

create table public.big_event_invites (
  event_id    uuid not null references public.events (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  invited_at  timestamptz not null default now(),
  invited_by  text default public.auth_email(),
  primary key (event_id, profile_id)
);
create index big_event_invites_profile_idx on public.big_event_invites (profile_id);

create table public.big_event_applications (
  event_id    uuid not null references public.events (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  -- What they would like to do: OC, helper, or either.
  wants       text not null default 'either' constraint big_event_applications_wants_check check (wants in ('oc', 'helper', 'either')),
  note        text not null default '' constraint big_event_applications_note_check check (length(note) <= 1000),
  status      text not null default 'applied' constraint big_event_applications_status_check check (status in ('applied', 'picked', 'not_picked', 'withdrawn')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text,
  primary key (event_id, profile_id)
);
create index big_event_applications_profile_idx on public.big_event_applications (profile_id);
create trigger big_event_applications_updated_at before update on public.big_event_applications for each row execute function public.set_updated_at();

-- Whether the signed-in member may see (and answer) the event's call.
create or replace function public.may_answer_big_call(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member() and exists (
    select 1 from public.big_event_calls c
    join public.events e on e.id = c.event_id
    where c.event_id = event
      and e.status in ('scheduled', 'understaffed', 'confirmed')
      and (c.audience = 'everyone'
           or exists (select 1 from public.big_event_invites i where i.event_id = event and i.profile_id = auth.uid()))
  );
$$;
grant execute on function public.may_answer_big_call(uuid) to authenticated;

alter table public.big_event_calls enable row level security;
alter table public.big_event_invites enable row level security;
alter table public.big_event_applications enable row level security;
create policy "The team reads calls, members the ones for them" on public.big_event_calls for select to authenticated
  using (public.is_team() or public.may_answer_big_call(event_id));
create policy "The team reads invites, members their own" on public.big_event_invites for select to authenticated
  using (public.is_team() or (public.is_workspace_member() and profile_id = auth.uid()));
create policy "The team reads answers, members their own" on public.big_event_applications for select to authenticated
  using (public.is_team() or (public.is_workspace_member() and profile_id = auth.uid()));
revoke all on public.big_event_calls, public.big_event_invites, public.big_event_applications from anon;
-- Writes only through the functions below.

create or replace function private.require_big_event_planner(event uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_role('events') then
    raise exception 'Only the Events team can do this' using errcode = '42501';
  end if;
  if not private.is_big_event(event) then
    raise exception 'Only weekend trips and special events have a call' using errcode = '22023';
  end if;
end;
$$;
revoke all on function private.require_big_event_planner(uuid) from public, anon, authenticated;

-- The Events team puts a draft on the calendar ('scheduled') or says the team is complete ('confirmed').
create or replace function public.set_big_event_stage(event uuid, stage text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev public.events;
begin
  perform private.require_big_event_planner(event);
  select * into ev from public.events e where e.id = event for update;
  if stage = 'scheduled' then
    if ev.status <> 'draft' then
      raise exception 'It is on the calendar already' using errcode = '22023';
    end if;
    update public.events set status = 'scheduled' where id = event;
  elsif stage = 'confirmed' then
    if ev.status not in ('scheduled', 'understaffed') then
      raise exception 'Put it on the calendar first' using errcode = '22023';
    end if;
    if not exists (select 1 from public.assignments a where a.event_id = event and a.status = 'active' and a.role = 'oc') then
      raise exception 'Pick an OC first' using errcode = '22023';
    end if;
    update public.events set status = 'confirmed' where id = event;
    perform private.request_chat_space(event);
  else
    raise exception 'Unknown stage' using errcode = '22023';
  end if;
  perform private.log('events', event::text, 'big_event_' || stage, event, null, '{}'::jsonb);
end;
$$;
revoke all on function public.set_big_event_stage(uuid, text) from public, anon;
grant execute on function public.set_big_event_stage(uuid, text) to authenticated;

-- Opens (or changes, or reopens) the call.
create or replace function public.open_big_event_call(event uuid, audience text, message text default '', closes_at timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_big_event_planner(event);
  if audience not in ('everyone', 'invited') then
    raise exception 'Say who may answer' using errcode = '22023';
  end if;
  if closes_at is not null and closes_at < now() then
    raise exception 'The closing date is in the past' using errcode = '22023';
  end if;
  insert into public.big_event_calls as c (event_id, audience, message, closes_at)
  values (event, audience, left(coalesce(message, ''), 2000), closes_at)
  on conflict (event_id) do update set
    audience = excluded.audience, message = excluded.message, closes_at = excluded.closes_at, closed_at = null;
end;
$$;
revoke all on function public.open_big_event_call(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.open_big_event_call(uuid, text, text, timestamptz) to authenticated;

create or replace function public.close_big_event_call(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_big_event_planner(event);
  update public.big_event_calls set closed_at = now() where event_id = event and closed_at is null;
end;
$$;
revoke all on function public.close_big_event_call(uuid) from public, anon;
grant execute on function public.close_big_event_call(uuid) to authenticated;

-- Invites a member (invited = true) or takes the invitation back.
create or replace function public.invite_to_big_event(event uuid, profile uuid, invited boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_big_event_planner(event);
  if invited then
    if not exists (select 1 from public.profiles p where p.id = profile) then
      raise exception 'Not found' using errcode = 'P0002';
    end if;
    insert into public.big_event_invites (event_id, profile_id) values (event, profile) on conflict do nothing;
  else
    delete from public.big_event_invites where event_id = event and profile_id = profile;
  end if;
end;
$$;
revoke all on function public.invite_to_big_event(uuid, uuid, boolean) from public, anon;
grant execute on function public.invite_to_big_event(uuid, uuid, boolean) to authenticated;

-- A member says they would like to help (or changes what they said).
create or replace function public.answer_big_event_call(event uuid, wants text, note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.big_event_calls;
  prior text;
begin
  if not public.may_answer_big_call(event) then
    raise exception 'This call is not open to you' using errcode = '42501';
  end if;
  select * into c from public.big_event_calls where event_id = event;
  if c.closed_at is not null or (c.closes_at is not null and c.closes_at < now()) then
    raise exception 'The call has closed' using errcode = '22023';
  end if;
  if wants not in ('oc', 'helper', 'either') then
    raise exception 'Say what you would like to do' using errcode = '22023';
  end if;
  if exists (select 1 from public.assignments a where a.event_id = event and a.profile_id = auth.uid() and a.status = 'active') then
    raise exception 'You are on the team already' using errcode = '22023';
  end if;
  select status into prior from public.big_event_applications where event_id = event and profile_id = auth.uid();
  if prior = 'not_picked' then
    raise exception 'The Events team has decided already' using errcode = '22023';
  end if;
  insert into public.big_event_applications (event_id, profile_id, wants, note)
  values (event, auth.uid(), wants, left(coalesce(note, ''), 1000))
  on conflict (event_id, profile_id) do update set wants = excluded.wants, note = excluded.note, status = 'applied', decided_at = null, decided_by = null;
end;
$$;
revoke all on function public.answer_big_event_call(uuid, text, text) from public, anon;
grant execute on function public.answer_big_event_call(uuid, text, text) to authenticated;

create or replace function public.withdraw_big_event_answer(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.big_event_applications set status = 'withdrawn'
  where event_id = event and profile_id = auth.uid() and status = 'applied';
  if not found then
    raise exception 'Nothing to withdraw' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.withdraw_big_event_answer(uuid) from public, anon;
grant execute on function public.withdraw_big_event_answer(uuid) to authenticated;

-- The Events team picks someone who answered (as OC or helper), or says "not this time".
create or replace function public.decide_big_event_answer(event uuid, profile uuid, decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
begin
  perform private.require_big_event_planner(event);
  if decision not in ('oc', 'helper', 'not_picked') then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
  update public.big_event_applications
  set status = case when decision = 'not_picked' then 'not_picked' else 'picked' end, decided_at = now(), decided_by = public.auth_email()
  where event_id = event and profile_id = profile and status in ('applied', 'picked', 'not_picked');
  if not found then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if decision in ('oc', 'helper') then
    select a.id into existing from public.assignments a where a.event_id = event and a.profile_id = profile and a.status = 'active';
    if existing is null then
      insert into public.assignments (event_id, profile_id, role, source) values (event, profile, decision, 'manual');
    else
      update public.assignments set role = decision where id = existing;
    end if;
  end if;
end;
$$;
revoke all on function public.decide_big_event_answer(uuid, uuid, text) from public, anon;
grant execute on function public.decide_big_event_answer(uuid, uuid, text) to authenticated;

-- ── The budget: two steps, two people ───────────────────────────────────────
alter table public.event_budgets drop constraint event_budgets_status_check;
alter table public.event_budgets add constraint event_budgets_status_check
  check (status in ('draft', 'submitted', 'checked', 'approved', 'declined', 'discussing'));
alter table public.event_budgets add column checked_at timestamptz, add column checked_by text;
comment on column public.event_budgets.checked_by is
  'A big event''s budget: who of Finance checked it (status ''checked''); the Treasurer or the Board approves it then – someone else.';

-- Finance's (or the Board's) answer. For a weekend trip or special event,
-- Finance's "approve" is the check; the Treasurer (or the Board) approves
-- after – not the person who checked it.
create or replace function public.review_event_budget(event uuid, decision text, remarks text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.event_budgets;
  clean text := left(trim(coalesce(remarks, '')), 4000);
  big boolean := private.is_big_event(event);
  final_say boolean := exists (select 1 from public.role_members r where r.email = public.auth_email() and r.role in ('treasurer', 'board'))
                       and public.is_workspace_member();
  outcome text := decision;
begin
  if not private.may_review_budget() then
    raise exception 'Only Finance (or the Board) reviews budgets' using errcode = '42501';
  end if;
  if decision not in ('approved', 'declined', 'discussing') then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
  select * into b from public.event_budgets where event_id = event for update;
  if b.event_id is null or b.status = 'draft' then
    raise exception 'The OC has not sent this budget yet' using errcode = '22023';
  end if;
  if decision in ('declined', 'discussing') and clean = '' then
    raise exception 'Write what should change or what to discuss' using errcode = '22023';
  end if;
  if big and decision = 'approved' then
    if b.status = 'checked' then
      if not final_say then
        raise exception 'Finance has checked it – the Treasurer (or the Board) approves it now' using errcode = '42501';
      end if;
      if lower(coalesce(b.checked_by, '')) = lower(public.auth_email()) then
        raise exception 'You checked this budget – someone else approves it' using errcode = '42501';
      end if;
    else
      -- The first look is always the check, also by the Treasurer.
      outcome := 'checked';
    end if;
  end if;
  update public.event_budgets
  set status = outcome, remarks = clean, reviewed_at = now(), reviewed_by = public.auth_email(),
      checked_at = case when outcome = 'checked' then now() when outcome = 'approved' then checked_at else null end,
      checked_by = case when outcome = 'checked' then public.auth_email() when outcome = 'approved' then checked_by else null end
  where event_id = event;
  if outcome = 'approved' then
    update public.events e set price_cents = b.price_cents where e.id = event and e.price_cents is distinct from b.price_cents;
    -- A description Comms approved while it waited for Finance goes out now (round 2026-12-20).
    perform private.request_description_publish(event);
  end if;
  perform private.log('event_budget', event::text, outcome, event, null, jsonb_build_object('remarks', clean));
  perform private.enqueue_job('chat.budget_review', jsonb_build_object('event_id', event, 'decision', outcome),
    'chat.budget_review:' || event || ':' || extract(epoch from now())::bigint, event);
end;
$$;
revoke all on function public.review_event_budget(uuid, text, text) from public, anon;
grant execute on function public.review_event_budget(uuid, text, text) to authenticated;

-- ── Saving a budget (costs may say when they are paid; big events list costs) ─
CREATE OR REPLACE FUNCTION public.save_event_budget(event uuid, price_cents integer, expected_participants integer, expected_income_cents integer, costs jsonb, reason text, submit boolean DEFAULT false, esncard_price_cents integer DEFAULT NULL::integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  b public.event_budgets;
  line jsonb;
  money_changed boolean;
  next_status text;
  card integer := case when coalesce(save_event_budget.price_cents, 0) = 0 then null else save_event_budget.esncard_price_cents end;
begin
  if not private.may_propose_budget(event) then
    raise exception 'Only the event''s OC or the Events team proposes its budget' using errcode = '42501';
  end if;
  if not exists (select 1 from public.events e where e.id = event) then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  for line in select * from jsonb_array_elements(coalesce(costs, '[]')) loop
    if jsonb_typeof(line) <> 'object'
       or coalesce(trim(line->>'label'), '') = ''
       or length(line->>'label') > 200
       or (line->>'amount_cents') !~ '^[0-9]{1,9}$'
       -- A big event's cost may say by when it is paid (a deposit, round 2026-12-20).
       or (line ? 'due_on' and coalesce(line->>'due_on', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then
      raise exception 'Each cost needs a name and an amount' using errcode = '22023';
    end if;
  end loop;
  if submit and save_event_budget.price_cents is null then
    raise exception 'Set the price – or mark the event as free' using errcode = '22023';
  end if;
  if card is not null and card > save_event_budget.price_cents then
    raise exception 'The ESNcard price is higher than the normal price' using errcode = '22023';
  end if;
  if submit and coalesce(trim(reason), '') = '' then
    raise exception 'Say briefly why this price' using errcode = '22023';
  end if;
  -- Big events (weekend trips, special events) list what they cost (round 2026-12-20).
  if submit and private.is_big_event(event) and jsonb_array_length(coalesce(costs, '[]')) = 0 then
    raise exception 'A weekend trip or special event lists its costs (bus, hostel, venue …)' using errcode = '22023';
  end if;

  select * into b from public.event_budgets where event_id = event for update;
  money_changed := b.event_id is null
    or b.price_cents is distinct from save_event_budget.price_cents
    or b.esncard_price_cents is distinct from card
    or b.expected_income_cents is distinct from coalesce(save_event_budget.expected_income_cents, 0)
    or b.costs is distinct from coalesce(save_event_budget.costs, '[]'::jsonb)
    or b.expected_participants is distinct from save_event_budget.expected_participants;

  next_status := case
    when submit then 'submitted'
    when b.event_id is null then 'draft'
    -- An approved budget whose money changed needs Finance again.
    when b.status in ('approved', 'checked') and money_changed then 'submitted'
    else b.status
  end;

  insert into public.event_budgets as t (event_id, price_cents, esncard_price_cents, expected_participants, expected_income_cents, costs, reason, status, submitted_at, submitted_by)
  values (event, save_event_budget.price_cents, card, save_event_budget.expected_participants, coalesce(save_event_budget.expected_income_cents, 0),
          coalesce(save_event_budget.costs, '[]'), left(coalesce(save_event_budget.reason, ''), 4000), next_status,
          case when next_status = 'submitted' then now() end, case when next_status = 'submitted' then public.auth_email() end)
  on conflict (event_id) do update set
    price_cents = excluded.price_cents,
    esncard_price_cents = excluded.esncard_price_cents,
    expected_participants = excluded.expected_participants,
    expected_income_cents = excluded.expected_income_cents,
    costs = excluded.costs,
    reason = excluded.reason,
    status = excluded.status,
    submitted_at = case when excluded.status = 'submitted' and t.status <> 'submitted' then now() else t.submitted_at end,
    submitted_by = case when excluded.status = 'submitted' and t.status <> 'submitted' then public.auth_email() else t.submitted_by end,
    updated_by = public.auth_email();

  if next_status = 'submitted' and (b.event_id is null or b.status <> 'submitted') then
    perform private.log('event_budget', event::text, 'submitted', event);
  end if;
  return next_status;
end;
$function$;

-- ── The description deadline: the event's own, else the month's ─────────────
CREATE OR REPLACE FUNCTION private.description_due_at(event uuid)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when coalesce(e.description_deadline, c.description_deadline) is null or coalesce(d.status, 'missing') in ('submitted', 'approved', 'published') then null
    when d.submitted_at is null then least(coalesce(e.description_deadline, c.description_deadline), e.starts_at - interval '24 hours')
    else least(
      greatest(coalesce(e.description_deadline, c.description_deadline),
               coalesce((select max(r.created_at) from public.reviews r where r.event_id = e.id and r.decision = 'changes_requested'), d.submitted_at)
               + make_interval(days => coalesce((select (s.value #>> '{}')::int from public.app_settings s where s.key = 'description_fix_days'), 4))),
      e.starts_at - interval '24 hours')
  end
  from public.events e
  left join public.planning_cycles c on c.id = e.cycle_id
  left join public.descriptions d on d.event_id = e.id
  where e.id = event;
$function$

;
CREATE OR REPLACE FUNCTION public.description_overview()
 RETURNS TABLE(event_id uuid, title text, starts_at timestamp with time zone, deadline timestamp with time zone, status text, submitted_at timestamp with time zone, published_at timestamp with time zone, late boolean, cycle_id uuid, cycle_month date, missed boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select e.id, e.title, e.starts_at, coalesce(e.description_deadline, c.description_deadline), coalesce(d.status, 'missing'),
         d.submitted_at, d.published_at,
         coalesce(d.status, 'missing') in ('missing', 'draft', 'changes_requested')
           and coalesce(e.description_deadline, c.description_deadline) is not null and coalesce(e.description_deadline, c.description_deadline) < now()
           and e.starts_at > now(),
         c.id, c.month,
         coalesce(d.status, 'missing') <> 'published' and e.starts_at <= now()
  from public.events e
  left join public.planning_cycles c on c.id = e.cycle_id
  left join public.descriptions d on d.event_id = e.id
  where e.status in ('confirmed', 'understaffed', 'completed')
    and e.source = 'platform'
    and (public.is_team() or public.is_event_staff(e.id));
$function$

;
CREATE OR REPLACE FUNCTION public.send_oc_reminders(at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s jsonb := coalesce((select v.value from public.app_settings v where v.key = 'oc_reminders'),
                      '{"description_days_before": 3, "description_every_days": 1, "handin_days_after": 1, "handin_every_days": 3, "handin_max": 3}');
  today date := (at at time zone 'Europe/Berlin')::date;
  hour int := extract(hour from at at time zone 'Europe/Berlin')::int;
  ev record;
  prev record;
  key text;
  n integer := 0;
begin
  if hour < 10 or hour >= 20 then
    return 0;
  end if;

  -- Descriptions: not in, the event ahead, the deadline close (or passed: sent back for changes).
  if (s ->> 'description_days_before')::int > 0 then
    for ev in
      select e.id, e.cycle_id
      from public.events e
      left join public.planning_cycles c on c.id = e.cycle_id
      where c.status = 'confirmed'
        and coalesce(e.description_deadline, c.description_deadline) is not null
        and (coalesce(e.description_deadline, c.description_deadline) at time zone 'Europe/Berlin')::date - today <= (s ->> 'description_days_before')::int
        and e.status in ('confirmed', 'understaffed')
        and e.starts_at > at
        and not exists (select 1 from public.descriptions d where d.event_id = e.id and d.status in ('submitted', 'approved', 'published'))
    loop
      select * into prev from private.oc_reminders_sent(ev.id, 'description');
      continue when prev.last_at is not null and today - (prev.last_at at time zone 'Europe/Berlin')::date < (s ->> 'description_every_days')::int;
      key := 'chat.remind_oc:description:' || ev.id || ':' || today;
      continue when exists (select 1 from public.jobs j where j.idempotency_key = key);
      perform private.enqueue_job('chat.remind_oc', jsonb_build_object('event_id', ev.id, 'about', 'description'), key, ev.id);
      perform private.log('events', ev.id::text, 'remind', ev.id, ev.cycle_id, jsonb_build_object('reminded', 'description', 'automatic', true));
      n := n + 1;
    end loop;
  end if;

  -- Hand-in: the event is over, something is missing, within the reminders' window.
  if (s ->> 'handin_days_after')::int > 0 then
    for ev in
      select e.id, e.cycle_id
      from public.events e
      left join public.attendance_lists l on l.event_id = e.id
      where e.status in ('confirmed', 'understaffed', 'completed')
        and coalesce(e.ends_at, e.starts_at) < at
        and today - (coalesce(e.ends_at, e.starts_at) at time zone 'Europe/Berlin')::date
            between (s ->> 'handin_days_after')::int
                and (s ->> 'handin_days_after')::int + (s ->> 'handin_every_days')::int * (s ->> 'handin_max')::int
        and (l.signed_off_at is null
             or not private.photos_in(e.id)
             or not exists (select 1 from public.event_reports r where r.event_id = e.id))
    loop
      select * into prev from private.oc_reminders_sent(ev.id, 'handin');
      continue when prev.sent >= (s ->> 'handin_max')::int;
      continue when prev.last_at is not null and today - (prev.last_at at time zone 'Europe/Berlin')::date < (s ->> 'handin_every_days')::int;
      key := 'chat.remind_oc:handin:' || ev.id || ':' || today;
      continue when exists (select 1 from public.jobs j where j.idempotency_key = key);
      perform private.enqueue_job('chat.remind_oc', jsonb_build_object('event_id', ev.id, 'about', 'handin'), key, ev.id);
      perform private.log('events', ev.id::text, 'remind', ev.id, ev.cycle_id, jsonb_build_object('reminded', 'handin', 'automatic', true));
      n := n + 1;
    end loop;
  end if;
  return n;
end;
$function$

;

-- "Reset demo data" wipes the calls too.
create or replace function private.staging_wipe_lists()
returns table (table_name text, action text)
language sql
immutable
set search_path = ''
as $$
  select t, 'wipe' from unnest(array[
    'activity_log', 'app_feedback', 'assignment_drop_reasons', 'assignments', 'attendance_lists', 'attendance_reports',
    'big_event_applications', 'big_event_calls', 'big_event_invites',
    'calendar_feeds',
    'backup_runs', 'cancellation_requests', 'cash_box_changes', 'cash_boxes', 'cash_reports', 'comms_todos', 'description_versions', 'descriptions',
    'esn_access_tokens', 'event_budgets', 'esn_uploads', 'event_chat_members', 'event_feedback', 'event_formats', 'event_ideas', 'event_photo_folders',
    'event_reports', 'event_series', 'event_stats', 'events', 'fake_chat_members', 'fake_chat_messages',
    'fake_chat_spaces', 'fake_directory_members', 'fake_drive_files', 'fake_drive_folders',
    'feedback_throttle', 'idea_partners', 'internal_attendance', 'internal_event_people', 'internal_events', 'jobs',
    'participants', 'payout_batches', 'payout_details', 'planning_cycles', 'preapprovals',
    'profile_payout_details', 'receipts',
    'reimbursements', 'reviews', 'room_requests', 'sugar_notes', 'sugar_reactions', 'sugar_reports', 'sugar_seen',
    'trip_budgets', 'volunteer_blacklist', 'volunteer_choices', 'volunteer_responses'
  ]) as t
  union all
  select t, 'keep' from unnest(array[
    'app_settings', 'event_categories', 'internal_kind_settings', 'organiser_acknowledgements', 'profiles',
    'reimbursement_policies', 'reimbursement_rules', 'role_members'
  ]) as t;
$$;
revoke all on function private.staging_wipe_lists() from public, anon, authenticated;

-- Open slots ("Help wanted", claim a slot): not on events the Events team
-- handpicks for – the big events made on their own track. (Those an older
-- month's schedule made keep the roster's ways.)
create or replace function public.open_slots()
returns table (event_id uuid, open_oc boolean, open_helpers integer)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select e.id,
           (select count(*) from public.assignments a where a.event_id = e.id and a.role = 'oc' and a.status = 'active') < e.ocs_needed,
           greatest(0, e.helpers_needed - (
             select count(*) from public.assignments a where a.event_id = e.id and a.role = 'helper' and a.status = 'active'
           ))::integer
    from public.events e
    where public.is_workspace_member()
      and e.status in ('confirmed', 'understaffed')
      and e.starts_at > now()
      and public.roster_published(e.id)
      and not (e.cycle_id is null and e.type in ('special', 'weekend_trip') and e.source = 'platform')
  ) s (event_id, open_oc, open_helpers)
  where s.open_oc or s.open_helpers > 0;
$$;
