-- ============================================================
-- MESA Events Platform – retention of members' records (2026-12-22)
--
-- What the privacy notice (section 4) promises, done every night:
-- * Claims and their receipts, once paid or rejected: deleted at the end of
--   the tenth calendar year after they were settled (accounting records,
--   § 147 AO). Their bank details went when they were settled already.
-- * Reliability notes (attendance_reports) and drop-out reasons: deleted a
--   year after they were written – the reason can be personal ("ill").
-- * Block list entries: deleted a year after the member was taken off it.
-- The periods are the board's to change (legal/DATA_PROTECTION.md §10);
-- change them here and in legal/privacy.*.md together.
-- ============================================================

create or replace function public.delete_expired_member_records(at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- The end of the tenth calendar year after: settled before 1 January ten years ago.
  accounts_before timestamptz := date_trunc('year', at at time zone 'Europe/Berlin') at time zone 'Europe/Berlin' - interval '10 years';
  claims integer;
  receipts integer;
  reports integer;
  reasons integer;
  blocks integer;
  freed uuid[];
begin
  -- Settled claims first, then the receipts left without a claim.
  with gone as (
    delete from public.reimbursements r
    where r.status in ('paid', 'rejected') and coalesce(r.paid_at, r.updated_at) < accounts_before
    returning r.receipt_id
  )
  select count(*), coalesce(array_agg(receipt_id), '{}') into claims, freed from gone;
  delete from public.receipts rc
  where rc.id = any(freed) and not exists (select 1 from public.reimbursements r where r.receipt_id = rc.id);
  get diagnostics receipts = row_count;

  delete from public.attendance_reports where reported_at < at - interval '1 year';
  get diagnostics reports = row_count;
  delete from public.assignment_drop_reasons where created_at < at - interval '1 year';
  get diagnostics reasons = row_count;
  delete from public.volunteer_blacklist where removed_at is not null and removed_at < at - interval '1 year';
  get diagnostics blocks = row_count;

  return jsonb_build_object('claims', claims, 'receipts', receipts, 'reliability_notes', reports, 'drop_reasons', reasons, 'block_list', blocks);
end;
$$;
revoke all on function public.delete_expired_member_records(timestamptz) from public, anon, authenticated;
grant execute on function public.delete_expired_member_records(timestamptz) to service_role;
select cron.schedule('delete-expired-member-records', '55 3 * * *', 'select public.delete_expired_member_records()');
