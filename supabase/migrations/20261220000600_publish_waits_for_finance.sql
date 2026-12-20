-- ============================================================
-- MESA Events Platform – the post waits for Finance, not Comms' review
-- (round 2026-12-20).
--
-- Finance looks at the pricing after the description is written. Comms
-- approving the text no longer waits for Finance (it was refused until then,
-- so Comms had to come back later); instead the Chat post waits:
-- * Comms approves any time (review_description has no budget check);
-- * request_description_publish() sends only with an approved budget, so an
--   approved description stays "approved" until Finance approves the price;
-- * Finance approving the budget requests the publication by itself;
-- * publish_description() (by hand) refuses without an approved budget.
-- ============================================================

create or replace function private.request_description_publish(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.descriptions d where d.event_id = event and d.status = 'approved') then
    return;
  end if;
  -- No post with a price Finance has not approved (round 2026-12-20).
  if not exists (select 1 from public.event_budgets b where b.event_id = event and b.status = 'approved') then
    return;
  end if;
  if not exists (select 1 from public.events e where e.id = event and e.chat_space_requested_at is not null and e.status not in ('cancelled', 'dropped')) then
    return;
  end if;
  update public.descriptions set publish_requested_at = now() where event_id = event;
  perform private.enqueue_job('chat.publish_description', jsonb_build_object('event_id', event), 'chat.publish_description:' || event, event, true);
end;
$$;
revoke all on function private.request_description_publish(uuid) from public, anon, authenticated;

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
  insert into public.reviews (event_id, reviewer, decision, comment, version)
  values (event, public.auth_email(), decision, left(coalesce(comment, ''), 4000), d.version);
  if decision = 'approved' then
    update public.descriptions
    set status = 'approved', approved_fields = d.fields, approved_text = rendered, approved_at = now(), approved_by = public.auth_email()
    where event_id = event;
    insert into public.description_versions (event_id, version, kind, fields, text, created_by)
    values (event, d.version, 'approved', d.fields, rendered, public.auth_email());
    -- Posted now if Finance has approved the pricing, else when Finance does.
    perform private.request_description_publish(event);
  else
    update public.descriptions set status = 'changes_requested' where event_id = event;
  end if;
end;
$$;
revoke all on function public.review_description(uuid, text, text, text) from public, anon;
grant execute on function public.review_description(uuid, text, text, text) to authenticated;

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
    -- A description Comms approved while it waited for Finance goes out now (round 2026-12-20).
    perform private.request_description_publish(event);
  end if;
  perform private.log('event_budget', event::text, decision, event, null, jsonb_build_object('remarks', clean));
  -- Tell the OC in the event's Chat space (declined or to discuss: with the remarks).
  perform private.enqueue_job('chat.budget_review', jsonb_build_object('event_id', event, 'decision', decision),
    'chat.budget_review:' || event || ':' || extract(epoch from now())::bigint, event);
end;
$$;
revoke all on function public.review_event_budget(uuid, text, text) from public, anon;
grant execute on function public.review_event_budget(uuid, text, text) to authenticated;

create or replace function public.publish_description(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role('comms') then
    raise exception 'Only the Comms team publishes descriptions' using errcode = '42501';
  end if;
  if not exists (select 1 from public.descriptions where event_id = event and status = 'approved') then
    raise exception 'Only approved descriptions can be published' using errcode = '22023';
  end if;
  if not exists (select 1 from public.event_budgets b where b.event_id = event and b.status = 'approved') then
    raise exception 'Finance has not approved the pricing yet' using errcode = '22023';
  end if;
  if not exists (select 1 from public.events where id = event and chat_space_requested_at is not null) then
    raise exception 'The event has no Chat space yet' using errcode = '22023';
  end if;
  update public.descriptions set publish_requested_at = now() where event_id = event;
  perform private.enqueue_job('chat.publish_description', jsonb_build_object('event_id', event), 'chat.publish_description:' || event, event, true);
end;
$$;
