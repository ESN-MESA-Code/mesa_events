-- ============================================================
-- Finance cannot approve more than the receipt says (2026-12-26). A comma in
-- the wrong place ("189" for € 18.90) went through and stood in the transfer.
-- ============================================================
do $$
declare
  def text := pg_get_functiondef('public.check_reimbursement(uuid, integer, text)'::regprocedure);
  anchor text := '  if r.status = ''not_submitted'' then';
begin
  if position(anchor in def) = 0 then
    raise exception 'check_reimbursement() looks different than expected';
  end if;
  execute replace(def, anchor, $q$  if approved > (select x.amount_cents from public.receipts x where x.id = r.receipt_id) then
    raise exception 'That is more than the receipt says – check the amount' using errcode = '22023';
  end if;
$q$ || anchor);
end;
$$;
