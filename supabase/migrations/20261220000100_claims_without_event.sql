-- ============================================================
-- MESA Events Platform – expenses not tied to an event (round 2026-12-20).
--
-- Members also buy things for MESA outside an event: pens for the office,
-- a cable for the projector. Such a claim has no event, so no OC/helper role
-- and no reimbursement rule to calculate it with: the kind is 'general', the
-- member says what it was for, the suggestion is the receipt's amount, and
-- Finance checks it like any other (Beleg → check → payout). Any member may
-- register one; only the claimant, Finance and the Board read it (the
-- existing policies). Withdrawing, the Beleg, checking, paying and the
-- profile's payout details work unchanged – none of them looks at the event.
-- ============================================================

alter table public.receipts alter column event_id drop not null;
alter table public.receipts drop constraint receipts_kind_check;
alter table public.receipts add constraint receipts_kind_check check (
  expense_kind in ('ticket', 'food_allowance', 'ancillary', 'travel_accommodation', 'further_expenses', 'social_ancillary', 'general')
);
-- An event's receipt has an event kind; a general one has no event and says what it was for.
alter table public.receipts add constraint receipts_general_check check (
  (event_id is null) = (expense_kind = 'general')
  and (event_id is not null or length(trim(description)) >= 3)
);

alter table public.reimbursements
  alter column event_id drop not null,
  alter column claimant_role drop not null,
  alter column policy_id drop not null,
  alter column policy_version drop not null,
  alter column rule_id drop not null;
alter table public.reimbursements drop constraint reimbursements_category_check;
alter table public.reimbursements add constraint reimbursements_category_check check (category in ('team_costs', 'ancillary_costs', 'general'));
-- A claim either belongs to an event (role, policy and rule) or is general (none of them).
alter table public.reimbursements add constraint reimbursements_general_check check (
  case
    when event_id is null then claimant_role is null and policy_id is null and policy_version is null and rule_id is null and category = 'general'
    else claimant_role is not null and policy_id is not null and policy_version is not null and rule_id is not null and category <> 'general'
  end
);

create or replace function public.register_general_receipt(vendor text, amount_cents integer, purchased_on date, description text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec_id uuid;
  claim_id uuid;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if length(trim(coalesce(description, ''))) < 3 then
    raise exception 'Say what you bought it for' using errcode = '22023';
  end if;
  if purchased_on > (now() at time zone 'Europe/Berlin')::date then
    raise exception 'The purchase date is in the future' using errcode = '22023';
  end if;

  insert into public.receipts (event_id, claimant_id, expense_kind, description, vendor, amount_cents, purchased_on)
  values (null, auth.uid(), 'general', left(trim(description), 500), vendor, amount_cents, purchased_on)
  returning id into rec_id;

  -- No rule to calculate with: Finance approves the amount when checking.
  insert into public.reimbursements (receipt_id, event_id, claimant_id, category, suggested_cents)
  values (rec_id, null, auth.uid(), 'general', amount_cents)
  returning id into claim_id;
  -- The profile's payout details reach the claim through the insert trigger.
  return claim_id;
end;
$$;
revoke all on function public.register_general_receipt(text, integer, date, text) from public, anon;
grant execute on function public.register_general_receipt(text, integer, date, text) to authenticated;
