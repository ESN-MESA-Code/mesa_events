-- ============================================================
-- MESA Events Platform – reimbursements in three steps (round 2026-12-20).
--
-- Review of the Finance screens: the claims went through two separate
-- clicks in two cards (paper receipt in, then approve), a claim could not be
-- approved until the member had given bank details (it sat in "To check"
-- with no way forward), payouts went out as one monthly batch marked paid
-- all at once, and "Pay early" marked a claim paid – which deletes the bank
-- details – before Finance had seen where to send the money.
--
-- Now: 1. Check – the paper receipt and the amount, in one step if the
-- receipt comes in at the same time. 2. Pay – one transfer per person with
-- the details shown, marked paid when it went out (any day; the bank
-- details are deleted then). 3. Done. Approving no longer waits for bank
-- details: paying does. The monthly batches stay for the claims already in
-- them (their page still works).
-- ============================================================

-- Approve (or approve another amount): from "receipt in", or straight from
-- "waiting for the receipt" when it is handed in now (marks it received).
create or replace function public.check_reimbursement(claim uuid, approved integer, note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reimbursements;
begin
  perform private.require_finance();
  select * into r from public.reimbursements where id = claim for update;
  if not found or r.status not in ('not_submitted', 'beleg_received') then
    raise exception 'This claim is not waiting for a check' using errcode = '22023';
  end if;
  if approved is null or approved < 0 then
    raise exception 'Enter the amount to pay' using errcode = '22023';
  end if;
  if r.status = 'not_submitted' then
    update public.receipts set beleg_received_at = now(), beleg_received_by = public.auth_email()
    where id = r.receipt_id and beleg_received_at is null;
  end if;
  update public.reimbursements
  set status = 'checked', approved_cents = approved, finance_note = left(coalesce(note, ''), 1000),
      checked_at = now(), checked_by = public.auth_email(), batch_id = null
  where id = claim;
end;
$$;
revoke all on function public.check_reimbursement(uuid, integer, text) from public, anon;
grant execute on function public.check_reimbursement(uuid, integer, text) to authenticated;

-- Finance transferred the money: marks these approved claims paid (one
-- person's, usually). Only claims with bank or PayPal details – the details
-- Finance just sent the money to; they are deleted once paid.
create or replace function public.pay_claims(claims uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform private.require_finance();
  if coalesce(array_length(claims, 1), 0) = 0 then
    raise exception 'Nothing to mark paid' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.reimbursements r
    where r.id = any(claims)
      and (r.status <> 'checked' or not exists (select 1 from public.payout_details d where d.reimbursement_id = r.id))
  ) then
    raise exception 'Only approved claims with bank or PayPal details can be marked paid' using errcode = '22023';
  end if;
  update public.reimbursements
  set status = 'paid', paid_at = now(), paid_by = public.auth_email(), early_payout = false
  where id = any(claims) and status = 'checked';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.pay_claims(uuid[]) from public, anon;
grant execute on function public.pay_claims(uuid[]) to authenticated;
