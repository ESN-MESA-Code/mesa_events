-- ============================================================
-- MESA Events Platform – Finance approves every event's budget
-- (round 2026-12-19).
--
-- The OC (or the Events team) proposes the ticket price, the expected
-- number of participants, the expected income and what the event costs
-- (one line per cost), with a short reason. Finance – or the Board, so
-- nothing waits on one person – approves, declines with remarks, or opens
-- a discussion in the event's Chat space. Comms approves a description
-- only once its budget is approved. Changing an approved budget's money
-- sends it back to Finance.
-- ============================================================

create table public.event_budgets (
  event_id                 uuid primary key references public.events(id) on delete cascade,
  -- Ticket price per person (null: free / no tickets).
  price_cents              integer constraint event_budgets_price_check check (price_cents is null or price_cents between 0 and 1000000),
  expected_participants    integer constraint event_budgets_participants_check check (expected_participants is null or expected_participants between 0 and 10000),
  -- The estimated return: ticket sales and anything else that comes in.
  expected_income_cents    integer not null default 0 constraint event_budgets_income_check check (expected_income_cents between 0 and 100000000),
  -- What the event costs: [{"label": "Bus", "amount_cents": 45000}, …]
  costs                    jsonb not null default '[]'
                           constraint event_budgets_costs_check check (jsonb_typeof(costs) = 'array' and jsonb_array_length(costs) <= 30),
  reason                   text not null default '' constraint event_budgets_reason_check check (length(reason) <= 4000),
  status                   text not null default 'draft'
                           constraint event_budgets_status_check check (status in ('draft', 'submitted', 'approved', 'declined', 'discussing')),
  remarks                  text not null default '' constraint event_budgets_remarks_check check (length(remarks) <= 4000),
  submitted_at             timestamptz,
  submitted_by             text,
  reviewed_at              timestamptz,
  reviewed_by              text,
  updated_at               timestamptz not null default now(),
  updated_by               text default public.auth_email()
);

create index event_budgets_status_idx on public.event_budgets(status);
create trigger event_budgets_updated_at before update on public.event_budgets for each row execute function public.set_updated_at();

-- The total cost of a budget's lines (cents).
create or replace function public.event_budget_costs(costs jsonb)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum((c->>'amount_cents')::integer), 0)::integer from jsonb_array_elements(coalesce(costs, '[]')) c;
$$;
grant execute on function public.event_budget_costs(jsonb) to authenticated;

alter table public.event_budgets enable row level security;
-- The event's people, every position (Finance needs it, Events and Comms look) and the Board.
-- The event's OC and the executive board (Finance, Events, Comms …); not the helpers.
create policy "The OC and the executive board read budgets" on public.event_budgets for select to authenticated
  using (public.is_team() or public.is_event_oc(event_id));
revoke all on public.event_budgets from anon;
-- Writes only through the functions below.

create or replace function private.may_propose_budget(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_event_oc(event) or public.has_role('events') or public.has_role('board');
$$;
revoke all on function private.may_propose_budget(uuid) from public, anon, authenticated;

create or replace function private.may_review_budget()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('finance') or public.has_role('board');
$$;
revoke all on function private.may_review_budget() from public, anon, authenticated;

-- Saves the proposal; submit = true sends it to Finance. Money changed on an
-- approved (or declined) budget goes back to "submitted" when sent again.
create or replace function public.save_event_budget(
  event uuid,
  price_cents integer,
  expected_participants integer,
  expected_income_cents integer,
  costs jsonb,
  reason text,
  submit boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.event_budgets;
  line jsonb;
  money_changed boolean;
  next_status text;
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
       or (line->>'amount_cents') !~ '^[0-9]{1,9}$' then
      raise exception 'Each cost needs a name and an amount' using errcode = '22023';
    end if;
  end loop;
  if submit and coalesce(trim(reason), '') = '' then
    raise exception 'Say briefly what the money is for' using errcode = '22023';
  end if;

  select * into b from public.event_budgets where event_id = event for update;
  money_changed := b.event_id is null
    or b.price_cents is distinct from save_event_budget.price_cents
    or b.expected_income_cents is distinct from coalesce(save_event_budget.expected_income_cents, 0)
    or b.costs is distinct from coalesce(save_event_budget.costs, '[]'::jsonb)
    or b.expected_participants is distinct from save_event_budget.expected_participants;

  next_status := case
    when submit then 'submitted'
    when b.event_id is null then 'draft'
    -- An approved budget whose money changed needs Finance again.
    when b.status = 'approved' and money_changed then 'submitted'
    else b.status
  end;

  insert into public.event_budgets as t (event_id, price_cents, expected_participants, expected_income_cents, costs, reason, status, submitted_at, submitted_by)
  values (event, save_event_budget.price_cents, save_event_budget.expected_participants, coalesce(save_event_budget.expected_income_cents, 0),
          coalesce(save_event_budget.costs, '[]'), left(coalesce(save_event_budget.reason, ''), 4000), next_status,
          case when next_status = 'submitted' then now() end, case when next_status = 'submitted' then public.auth_email() end)
  on conflict (event_id) do update set
    price_cents = excluded.price_cents,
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
$$;
revoke all on function public.save_event_budget(uuid, integer, integer, integer, jsonb, text, boolean) from public, anon;
grant execute on function public.save_event_budget(uuid, integer, integer, integer, jsonb, text, boolean) to authenticated;

-- Finance (or the Board) decides: approved, declined (with remarks) or
-- discussing (a message to the event's Chat space with the remarks).
-- Approving writes the price to the event.
create or replace function public.review_event_budget(event uuid, decision text, remarks text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.event_budgets;
  clean text := left(trim(coalesce(remarks, '')), 4000);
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
  update public.event_budgets
  set status = decision, remarks = clean, reviewed_at = now(), reviewed_by = public.auth_email()
  where event_id = event;
  if decision = 'approved' then
    update public.events e set price_cents = b.price_cents where e.id = event and e.price_cents is distinct from b.price_cents;
  end if;
  perform private.log('event_budget', event::text, decision, event, null, jsonb_build_object('remarks', clean));
  -- Tell the OC in the event's Chat space (declined or to discuss: with the remarks).
  perform private.enqueue_job('chat.budget_review', jsonb_build_object('event_id', event, 'decision', decision),
    'chat.budget_review:' || event || ':' || extract(epoch from now())::bigint, event);
end;
$$;
revoke all on function public.review_event_budget(uuid, text, text) from public, anon;
grant execute on function public.review_event_budget(uuid, text, text) to authenticated;

-- ── Comms approves a description only with an approved budget ─────────────
create or replace function public.review_description(event uuid, decision text, comment text, rendered text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.descriptions;
begin
  if not public.has_role('comms') then
    raise exception 'Only the Comms team reviews descriptions' using errcode = '42501';
  end if;
  if decision not in ('approved', 'changes_requested') then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
  select * into d from public.descriptions where event_id = event for update;
  if not found or d.status <> 'submitted' then
    raise exception 'This description is not waiting for review' using errcode = '22023';
  end if;
  if decision = 'changes_requested' and coalesce(trim(comment), '') = '' then
    raise exception 'Say what should change' using errcode = '22023';
  end if;
  if decision = 'approved' and (rendered is null or length(rendered) > 4096) then
    raise exception 'The approved text is missing or too long' using errcode = '22023';
  end if;
  if decision = 'approved' and not exists (select 1 from public.event_budgets b where b.event_id = event and b.status = 'approved') then
    raise exception 'Finance has not approved this event''s budget yet' using errcode = '22023';
  end if;
  insert into public.reviews (event_id, reviewer, decision, comment, version)
  values (event, public.auth_email(), decision, left(coalesce(comment, ''), 4000), d.version);
  if decision = 'approved' then
    update public.descriptions
    set status = 'approved', approved_fields = d.fields, approved_text = rendered, approved_at = now(), approved_by = public.auth_email()
    where event_id = event;
    insert into public.description_versions (event_id, version, kind, fields, text, created_by)
    values (event, d.version, 'approved', d.fields, rendered, public.auth_email());
    perform private.request_description_publish(event);
  else
    update public.descriptions set status = 'changes_requested' where event_id = event;
  end if;
end;
$$;
