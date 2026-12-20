-- ============================================================
-- MESA Events Platform – pricing as its own stage of the description
-- (round 2026-12-20).
--
-- The OC sets an event's pricing in the description editor (stage
-- "Pricing", between ESN Activities and the Comms hand-off): the normal
-- price, the ESNcard price, the expected return and why – sent to Finance
-- as before. The number of participants is the event's capacity, set once
-- in Basics; the budget takes it from there.
--
-- * event_budgets.esncard_price_cents: the price for ESNcard holders
--   (null: no separate price). Part of "the money": changing it on an
--   approved budget sends it to Finance again.
-- * A free event is price 0 (no ESNcard price). Sending a budget now needs a
--   price: null means "not set yet", never "free" (it was shown as "free"
--   but approving it made the event's price TBA).
-- ============================================================

alter table public.event_budgets add column esncard_price_cents integer
  constraint event_budgets_esncard_price_check check (esncard_price_cents is null or esncard_price_cents between 0 and 1000000);

drop function public.save_event_budget(uuid, integer, integer, integer, jsonb, text, boolean);

create function public.save_event_budget(event uuid, price_cents integer, expected_participants integer, expected_income_cents integer, costs jsonb, reason text,
                                         submit boolean default false, esncard_price_cents integer default null)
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
       or (line->>'amount_cents') !~ '^[0-9]{1,9}$' then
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
    when b.status = 'approved' and money_changed then 'submitted'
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
$$;
revoke all on function public.save_event_budget(uuid, integer, integer, integer, jsonb, text, boolean, integer) from public, anon;
grant execute on function public.save_event_budget(uuid, integer, integer, integer, jsonb, text, boolean, integer) to authenticated;
