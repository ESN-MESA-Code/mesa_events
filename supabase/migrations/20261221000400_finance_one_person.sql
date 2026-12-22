-- ============================================================
-- MESA Events Platform – Finance is one person with the final say
-- (round 2026-12-21, later).
--
-- MESA has one Finance person, and they decide about money alone. Before,
-- a weekend trip's or special event's budget needed two different people
-- (one in Finance "checked", someone else in Finance or the Board
-- approved): with one Finance person it stayed "checked" for good. And the
-- Board could approve or decline any budget in Finance's place.
--
-- * Only Finance reviews budgets (the Board and IT read along). One step
--   for every event: approve, decline with remarks, or talk in the Chat
--   space. Budgets left "checked" go back to "To review". The columns
--   checked_at / checked_by and the status 'checked' are gone.
-- * The approved budget is what the team may spend (it overlapped with two
--   older Finance tools, which it replaces):
--   - Trip budgets (a separate amount Finance set for a weekend trip's
--     social activities – with no page left to set it on since
--     2026-12-14, so every such claim said "no trip budget set") are a cost
--     line of the pricing that "covers" 'social_ancillary'. Claims of that
--     kind are paid within the approved lines.
--   - Pre-approvals of "further expenses" (attractions, museums): a cost
--     line that covers 'further_expenses' is approved with the budget, so
--     a claim within it needs no extra request. Something not planned is
--     still asked for on the hand-in page and decided by Finance.
--   trip_budgets is moved into the budgets and dropped.
-- Mirrors lib/eventPlanning.ts (COVERS) and lib/reimbursement.ts.
-- ============================================================

-- ── Only Finance decides ────────────────────────────────────────────────────
create or replace function private.may_review_budget()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('finance');
$$;
revoke all on function private.may_review_budget() from public, anon, authenticated;

update public.event_budgets set status = 'submitted' where status = 'checked';
alter table public.event_budgets drop constraint event_budgets_status_check;
alter table public.event_budgets add constraint event_budgets_status_check
  check (status in ('draft', 'submitted', 'approved', 'declined', 'discussing'));
alter table public.event_budgets drop column checked_at, drop column checked_by;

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
    raise exception 'Only Finance reviews budgets' using errcode = '42501';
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
    -- A description Comms approved while it waited for Finance goes out now (round 2026-12-20).
    perform private.request_description_publish(event);
  end if;
  perform private.log('event_budget', event::text, decision, event, null, jsonb_build_object('remarks', clean));
  perform private.enqueue_job('chat.budget_review', jsonb_build_object('event_id', event, 'decision', decision),
    'chat.budget_review:' || event || ':' || extract(epoch from now())::bigint, event);
end;
$$;
revoke all on function public.review_event_budget(uuid, text, text) from public, anon;
grant execute on function public.review_event_budget(uuid, text, text) to authenticated;

-- ── Saving: a cost may say what the team claims back from it ─────────────────
-- costs: [{"label": "Bus", "amount_cents": 45000, "due_on": "2027-01-10"},
--         {"label": "Team dinner", "amount_cents": 12000, "covers": "social_ancillary"}, …]
create or replace function public.save_event_budget(event uuid, price_cents integer, expected_participants integer, expected_income_cents integer, costs jsonb, reason text,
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
       or (line->>'amount_cents') !~ '^[0-9]{1,9}$'
       -- A cost may say by when it is paid (a deposit, round 2026-12-20).
       or (line ? 'due_on' and coalesce(line->>'due_on', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then
      raise exception 'Each cost needs a name and an amount' using errcode = '22023';
    end if;
    if line ? 'covers' and coalesce(line->>'covers', '') not in ('social_ancillary', 'further_expenses') then
      raise exception 'Unknown kind of expense on a cost' using errcode = '22023';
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

-- ── Trip budgets become cost lines of the approved budget ────────────────────
-- An event with a budget row gets the line appended (an approved budget
-- stays approved: Finance set the amount); one without gets an approved
-- budget with the event's price and that line.
update public.event_budgets b
set costs = b.costs || jsonb_build_array(jsonb_build_object(
      'label', coalesce(nullif(trim(t.note), ''), 'Team''s social activities'), 'amount_cents', t.amount_cents, 'covers', 'social_ancillary'))
from public.trip_budgets t
where t.event_id = b.event_id;

insert into public.event_budgets (event_id, price_cents, costs, reason, status, submitted_at, submitted_by, reviewed_at, reviewed_by)
select t.event_id, e.price_cents,
       jsonb_build_array(jsonb_build_object('label', coalesce(nullif(trim(t.note), ''), 'Team''s social activities'), 'amount_cents', t.amount_cents, 'covers', 'social_ancillary')),
       'Trip budget Finance set before the trip.', 'approved', t.set_at, t.set_by, t.set_at, t.set_by
from public.trip_budgets t
join public.events e on e.id = t.event_id
where not exists (select 1 from public.event_budgets b where b.event_id = t.event_id);

drop function public.set_trip_budget(uuid, integer, text);
drop function private.budget_left(uuid, uuid);
drop table public.trip_budgets;

-- What the approved budget sets aside for claims of `kind` (null: no such line, or not approved).
create or replace function private.budget_pot(event uuid, kind text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select sum((c->>'amount_cents')::integer)::integer
  from public.event_budgets b, jsonb_array_elements(b.costs) c
  where b.event_id = event and b.status = 'approved' and c->>'covers' = kind;
$$;
revoke all on function private.budget_pot(uuid, text) from public, anon, authenticated;

-- What is left of it: the pot minus the claims of that kind (not rejected).
-- A claim Finance pre-approved on its own is outside the plan and does not use it up.
create or replace function private.budget_left(event uuid, kind text, except_claim uuid default null)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select private.budget_pot(event, kind) - coalesce((
    select sum(coalesce(r.approved_cents, r.suggested_cents))
    from public.reimbursements r join public.reimbursement_rules ru on ru.id = r.rule_id
    where r.event_id = event and ru.expense_kind = kind and r.status <> 'rejected' and r.preapproval_id is null and r.id is distinct from except_claim
  ), 0)::integer;
$$;
revoke all on function private.budget_left(uuid, text, uuid) from public, anon, authenticated;

-- The pots of an event for its people (the hand-in page shows what is left;
-- helpers cannot read the budget itself).
create or replace function public.event_budget_pots(event uuid)
returns table (kind text, approved_cents integer, left_cents integer)
language sql
stable
security definer
set search_path = ''
as $$
  select k, private.budget_pot(event, k), private.budget_left(event, k)
  from unnest(array['social_ancillary', 'further_expenses']) k
  where (public.is_team() or public.is_event_staff(event))
    and private.budget_pot(event, k) is not null;
$$;
revoke all on function public.event_budget_pots(uuid) from public, anon;
grant execute on function public.event_budget_pots(uuid) to authenticated;

create or replace function public.register_receipt(event uuid, kind text, vendor text, amount_cents integer, purchased_on date, description text default '', days integer default null,
                                                   payout_method text default null, account_holder text default null, iban text default null, paypal_email text default null,
                                                   preapproval uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  my_role text;
  pol public.reimbursement_policies;
  ru public.reimbursement_rules;
  pre public.preapprovals;
  sug record;
  rec_id uuid;
  claim_id uuid;
  preapproved boolean;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  select * into e from public.events where id = event;
  if not found or e.status in ('draft', 'dropped') then
    raise exception 'No such event' using errcode = '22023';
  end if;
  select a.role into my_role from public.assignments a
  where a.event_id = event and a.profile_id = auth.uid() and a.status = 'active';
  if my_role is null then
    raise exception 'Only the event''s OC and helpers claim expenses' using errcode = '42501';
  end if;
  select * into pol from public.reimbursement_policies where id = public.policy_for((e.starts_at at time zone 'Europe/Berlin')::date);
  if not found then
    raise exception 'No reimbursement policy in force' using errcode = '22023';
  end if;
  select * into ru from public.reimbursement_rules r
  where r.policy_id = pol.id and r.expense_kind = kind and r.event_type in (e.type::text, 'any')
  order by (r.event_type = 'any') limit 1;
  if not found then
    raise exception 'This kind of expense is not reimbursed for this event type' using errcode = '22023';
  end if;
  if preapproval is not null then
    select * into pre from public.preapprovals p where p.id = preapproval and p.requester_id = auth.uid() and p.event_id = event;
    if not found then
      raise exception 'No such pre-approval' using errcode = '22023';
    end if;
  end if;
  if payout_method is not null and payout_method not in ('bank', 'paypal') then
    raise exception 'Unknown payout method' using errcode = '22023';
  end if;
  insert into public.receipts (event_id, claimant_id, expense_kind, description, vendor, amount_cents, purchased_on, days)
  values (event, auth.uid(), kind, left(coalesce(description, ''), 500), vendor, amount_cents, purchased_on, case when ru.per_day then days end)
  returning id into rec_id;

  -- Approved beforehand: its own pre-approval, or a line of the approved budget with room for it.
  preapproved := coalesce(pre.status = 'approved', false)
    or (ru.requires_preapproval and coalesce(private.budget_left(event, kind, null), 0) >= amount_cents);
  select * into sug from public.suggest_reimbursement(ru.id, my_role, amount_cents, days, preapproved,
                                                      case when ru.within_trip_budget then private.budget_left(event, kind, null) end);
  insert into public.reimbursements (receipt_id, event_id, claimant_id, claimant_role, category, policy_id, policy_version, rule_id,
                                     suggested_cents, flags, payout_method, preapproval_id)
  values (rec_id, event, auth.uid(), my_role, ru.category, pol.id, pol.version, ru.id, sug.suggested_cents, sug.flags, payout_method, pre.id)
  returning id into claim_id;
  if payout_method is not null then
    insert into public.payout_details (reimbursement_id, account_holder, iban, paypal_email)
    values (claim_id, nullif(trim(account_holder), ''),
            case when payout_method = 'bank' then upper(replace(iban, ' ', '')) end,
            case when payout_method = 'paypal' then lower(trim(paypal_email)) end);
  end if;
  return claim_id;
end;
$$;

-- The rules' notes say where the money comes from now.
update public.reimbursement_rules set condition_note = 'in the approved budget, or Finance''s pre-approval before purchase'
where expense_kind = 'further_expenses' and condition_note ilike '%pre-approval%';
update public.reimbursement_rules set condition_note = 'within the approved budget''s line for the team''s social activities'
where expense_kind = 'social_ancillary' and condition_note ilike '%trip budget%';

-- "Reset demo data": trip_budgets is gone.
do $$
declare
  def text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
  changed text := replace(def, '''trip_budgets'', ', '');
begin
  if changed = def then
    raise exception 'trip_budgets not found in staging_wipe_lists';
  end if;
  execute changed;
end;
$$;
