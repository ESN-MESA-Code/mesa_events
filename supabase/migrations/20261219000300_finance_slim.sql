-- ============================================================
-- MESA Events Platform – Finance slimmed down (round 2026-12-19).
--
-- The Finance position asked for a to-do list, not a bookkeeping system:
-- no ledger, no budget or planned balance, no PayPal / bank / pretix
-- imports, no PayPal QR codes, no tax reports. The money itself is kept
-- in MESA's own accounting outside the app.
--
-- What stays: reimbursements (claims, rules, payout batches), cash boxes
-- (count, OC sign-off, Finance checks) and – new in
-- 20261219000400_event_budgets.sql – Finance's approval of every event's
-- budget.
--
-- Nothing of this was deployed (docs/PROGRESS.md); the dropped tables only
-- ever held demo data.
-- ============================================================

-- ── Cash boxes no longer book into a ledger: checked is the last step ─────
drop function if exists public.book_cash_report(uuid, uuid);

create or replace function public.reopen_cash_report(report uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_finance();
  update public.cash_reports set closed_at = null, closed_by = null, checked_at = null, checked_by = null
  where id = report and closed_at is not null;
  if not found then
    raise exception 'This cash box is open' using errcode = '22023';
  end if;
end;
$$;

-- ── pretix: the link stays (the website reads the page's text from it) ────
create or replace function public.set_pretix_ready(event uuid, ready boolean, link text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  post uuid;
  clean text := nullif(trim(coalesce(set_pretix_ready.link, '')), '');
  page_slug text;
begin
  perform private.require_comms();
  if clean is not null and clean !~ '^https?://' then
    raise exception 'Paste the link of the pretix page (https://…)' using errcode = '22023';
  end if;
  if not exists (select 1 from public.publication_channels c where c.key = 'pretix' and c.enabled) then
    raise exception 'pretix is switched off (Admin → Publishing channels)' using errcode = '22023';
  end if;
  if ready then
    if clean is null then
      raise exception 'Paste the link of the pretix page – the website shows its text and links to it' using errcode = '22023';
    end if;
    page_slug := private.pretix_slug_of(clean);
    if page_slug is null then
      raise exception 'This is not the link of a pretix event page (https://pretix.eu/<organizer>/<event>/)' using errcode = '22023';
    end if;
    if exists (select 1 from public.events e where lower(e.pretix_slug) = lower(page_slug) and e.id <> event) then
      raise exception 'Another event has this pretix page already' using errcode = '22023';
    end if;
  end if;
  select p.id into post
  from public.publication_posts p
  join public.publication_post_events pe on pe.post_id = p.id
  where pe.event_id = event and p.channel = 'pretix' and p.status = 'published'
  order by p.published_at
  limit 1;

  if ready then
    update public.events e set pretix_slug = page_slug where e.id = event and e.pretix_slug is distinct from page_slug;
    if post is not null then
      update public.publication_posts p set link = clean where p.id = post and p.link is distinct from clean;
      if found then
        perform private.log_post(post, 'update', jsonb_build_object('link', clean));
      end if;
      return;
    end if;
    perform private.check_post_event(event);
    insert into public.publication_posts (channel, scheduled_for, status, link, published_at, published_by)
    values ('pretix', now(), 'published', clean, now(), public.auth_email())
    returning id into post;
    insert into public.publication_post_events (post_id, event_id) values (post, event);
    perform private.log_post(post, 'insert', jsonb_build_object('published', true));
    perform private.enqueue_job('chat.channel_published', jsonb_build_object('event_id', event, 'channel', 'pretix'),
      'chat.channel_published:pretix:' || event, event);
    return;
  end if;

  for post in
    select p.id from public.publication_posts p join public.publication_post_events pe on pe.post_id = p.id
    where pe.event_id = event and p.channel = 'pretix' and p.status <> 'skipped'
  loop
    perform private.log_post(post, 'delete', '{}');
    delete from public.publication_post_events pe where pe.post_id = post and pe.event_id = event;
    delete from public.publication_posts p where p.id = post and not exists (select 1 from public.publication_post_events pe where pe.post_id = post);
  end loop;
end;
$$;

-- ── Payments, imports, QR codes, pretix orders ─────────────────────────────
drop function if exists public.book_payment;
drop function if exists public.unbook_payment(uuid);
drop function if exists public.ignore_payment(uuid, text);
drop function if exists public.link_pretix_event(uuid, text);
drop function if exists public.book_pretix_orders(uuid, uuid);
drop function if exists public.set_paypal_settings(text, text);
drop function if exists public.create_payment_link_here;
drop function if exists public.set_payment_link_active(uuid, boolean);
drop function if exists private.may_take_payments(uuid, uuid);

drop table if exists public.payments cascade;
drop table if exists public.payment_imports cascade;
drop table if exists public.payment_links cascade;
drop table if exists public.pretix_orders cascade;

drop function if exists private.guard_payment_link() cascade;
drop function if exists private.guard_payment_entry() cascade;
drop function if exists private.guard_payment_update() cascade;

-- ── Ledger, budget, planned balance ────────────────────────────────────────
drop table if exists public.budget_lines cascade;
drop table if exists public.account_balances cascade;
drop table if exists public.finance_entries cascade;
drop table if exists public.finance_categories cascade;
drop function if exists private.guard_finance_entry() cascade;

delete from public.app_settings where key in ('paypal_me_handle', 'paypal_account_name');
