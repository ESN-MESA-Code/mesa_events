-- ============================================================
-- MESA Events Platform – bank statements and the planned balance
-- (round 2026-12-14)
--
-- * payments / payment_imports take the bank account too: the CSV export
--   of Sparkasse online banking (lib/payments/bank.ts), next to PayPal.
--   Each booking once, by an ID made from its day, amount and name (the
--   export has none of its own). Bank details of the other side are not
--   stored.
-- * payments.suggested_ignore: the matching found that a payment is not new
--   income or spending (a transfer from PayPal, the payout of a claim, a
--   booking already in the ledger) but is not sure enough to set it aside
--   itself; Finance confirms.
-- * payments.reimbursement_id: the claim an outgoing payment paid. Paid
--   claims count as spending already, so the payment is set aside – and the
--   app knows that the money has left the account.
-- * book_payment books a bank payment with method "bank".
-- * budget_lines.set_aside: planned spending that is as good as spent – the
--   planned balance (lib/financeMoney.ts) takes it off the money MESA has.
-- ============================================================

alter table public.payment_imports drop constraint payment_imports_source_check;
alter table public.payment_imports add constraint payment_imports_source_check check (source in ('paypal', 'bank_csv', 'pretix_csv', 'pretix_api'));

alter table public.payments drop constraint payments_source_check;
alter table public.payments add constraint payments_source_check check (source in ('paypal', 'bank'));

alter table public.payments
  add column suggested_ignore text not null default ''
  constraint payments_suggested_ignore_check check (length(suggested_ignore) <= 200),
  add column reimbursement_id uuid references public.reimbursements(id) on delete set null;
create unique index payments_reimbursement_idx on public.payments(reimbursement_id) where reimbursement_id is not null;

alter table public.budget_lines add column set_aside boolean not null default false;

-- Books a payment: its gross amount as income (or spending) in a category,
-- optionally for an event or an internal event. PayPal keeps its fee, which
-- becomes a second line ("Bank and payment fees"); the bank charges its own
-- as bookings of their own.
create or replace function public.book_payment(
  payment uuid,
  category uuid,
  event uuid default null,
  internal_event uuid default null,
  link uuid default null,
  description text default null,
  matched_by text default 'manual'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
  dir text;
  from_bank boolean;
  receipt_ref text;
  fee_category uuid;
  text_of text;
begin
  perform private.require_finance();
  if num_nonnulls(event, internal_event) > 1 then
    raise exception 'Book a payment to an event or an internal event, not both' using errcode = '22023';
  end if;
  if matched_by not in ('reference', 'pretix', 'suggestion', 'manual') then
    raise exception 'Unknown way of matching' using errcode = '22023';
  end if;
  select * into p from public.payments where id = payment for update;
  if p.id is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if p.status <> 'open' then
    raise exception 'This payment is booked or ignored already' using errcode = '22023';
  end if;
  dir := case when p.gross_cents > 0 then 'income' else 'expense' end;
  if not exists (select 1 from public.finance_categories c where c.id = category and c.direction = dir) then
    raise exception 'Pick a category for %', case when dir = 'income' then 'income' else 'spending' end using errcode = '22023';
  end if;
  from_bank := p.source = 'bank';
  receipt_ref := case when from_bank then 'Bank statement ' || to_char(p.booked_on, 'DD.MM.YYYY') else left('PayPal ' || p.external_id, 100) end;
  text_of := coalesce(nullif(trim(description), ''), nullif(trim(p.subject), ''), nullif(trim(p.note), ''), nullif(trim(p.type), ''), case when from_bank then 'Bank payment' else 'PayPal payment' end);

  insert into public.finance_entries (direction, category_id, event_id, internal_event_id, amount_cents, booked_on, description, counterparty, payment_method, beleg_ref, beleg_received, note, payment_id, is_fee)
  values (dir, category, event, internal_event, abs(p.gross_cents), p.booked_on, left(text_of, 300), left(p.name, 200), case when from_bank then 'bank' else 'paypal' end, receipt_ref,
          -- An incoming payment is its own record, and so are the bank's charges on the statement; other spending still needs the invoice.
          dir = 'income' or (from_bank and exists (select 1 from public.finance_categories c where c.id = category and c.name = 'Bank and payment fees')),
          left(trim(p.note), 1000), p.id, false);

  if p.fee_cents <> 0 then
    select c.id into fee_category from public.finance_categories c
    where c.direction = case when p.fee_cents < 0 then 'expense' else 'income' end
      and c.name = case when p.fee_cents < 0 then 'Bank and payment fees' else 'Other income' end;
    if fee_category is null then
      select c.id into fee_category from public.finance_categories c where c.direction = case when p.fee_cents < 0 then 'expense' else 'income' end order by c.sort, c.name limit 1;
    end if;
    insert into public.finance_entries (direction, category_id, event_id, internal_event_id, amount_cents, booked_on, description, counterparty, payment_method, beleg_ref, beleg_received, payment_id, is_fee)
    values (case when p.fee_cents < 0 then 'expense' else 'income' end, fee_category, event, internal_event, abs(p.fee_cents), p.booked_on,
            left(case when from_bank then 'Bank fee: ' else 'PayPal fee: ' end || text_of, 300), case when from_bank then 'Bank' else 'PayPal' end,
            case when from_bank then 'bank' else 'paypal' end, receipt_ref, true, p.id, true);
  end if;

  perform set_config('private.booking', 'on', true);
  update public.payments set status = 'booked', link_id = link, matched_by = book_payment.matched_by, decided_at = now(), decided_by = public.auth_email()
  where id = p.id;
  perform set_config('private.booking', 'off', true);
end;
$$;
revoke all on function public.book_payment(uuid, uuid, uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.book_payment(uuid, uuid, uuid, uuid, uuid, text, text) to authenticated;

-- Opening a payment again also takes its claim off it.
create or replace function public.unbook_payment(payment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_finance();
  delete from public.finance_entries where payment_id = payment;
  perform set_config('private.booking', 'on', true);
  update public.payments set status = 'open', link_id = null, matched_by = null, ignore_reason = '', reimbursement_id = null, decided_at = null, decided_by = null
  where id = payment and status <> 'open';
  if not found then
    perform set_config('private.booking', 'off', true);
    raise exception 'This payment is open' using errcode = '22023';
  end if;
  perform set_config('private.booking', 'off', true);
end;
$$;
revoke all on function public.unbook_payment(uuid) from public, anon;
grant execute on function public.unbook_payment(uuid) to authenticated;
