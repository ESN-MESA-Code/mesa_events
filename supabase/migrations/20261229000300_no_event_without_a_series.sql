-- No event stays without a series (2026-12-29). The form settles it for a new one, the imports for theirs; whatever is left
-- (an import by hand, a form that broke off halfway) the app settles at night, by the same rule. So nobody has to sort
-- events any more, and sort_past_events() goes with the page that called it.
drop function public.sort_past_events(jsonb);

create function private.settle_left_over_series()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.enqueue_job('series.settle', '{}', 'series.settle:' || to_char(now(), 'YYYY-MM-DD'), null, true)
   where exists (select 1 from public.events where format_id is null and status not in ('cancelled', 'dropped'));
$$;
revoke all on function private.settle_left_over_series() from public, anon, authenticated;
select cron.schedule('settle-left-over-series', '20 3 * * *', 'select private.settle_left_over_series()');

-- A series that gets its category later gives it to its events and ideas that have none.
create function private.series_category_given()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was constant text := coalesce(current_setting('mesa.system_update', true), 'off');
begin
  perform set_config('mesa.system_update', 'on', true);
  update public.events set category_id = new.category_id where format_id = new.id and category_id is null;
  update public.event_ideas set category_id = new.category_id where format_id = new.id and category_id is null;
  perform set_config('mesa.system_update', was, true);
  return null;
end;
$$;
revoke all on function private.series_category_given() from public, anon, authenticated;
create trigger series_category_given after update of category_id on public.event_formats
  for each row when (old.category_id is null and new.category_id is not null) execute function private.series_category_given();
