-- ============================================================
-- MESA Events Platform – "use this text for the next runs?" (2026-12-27)
--
-- Once a description is approved that says something else than its series' text, the app asks Events and Comms whether
-- new runs should start from it. Saving a text answers it (event_series_texts.updated_at); "keep the old one" is noted
-- here, per event. A later approval of that event asks again.
--
-- Only adds.
-- ============================================================

create table public.event_series_text_decisions (
  event_id uuid primary key references public.events(id) on delete cascade,
  decided_at timestamptz not null default now(),
  decided_by text
);
alter table public.event_series_text_decisions enable row level security;
revoke all on public.event_series_text_decisions from public, anon, authenticated;
grant select on public.event_series_text_decisions to authenticated;
grant select, insert, update, delete on public.event_series_text_decisions to service_role;
create policy "Events and Comms read the decisions" on public.event_series_text_decisions for select to authenticated
  using (public.has_role('events') or public.has_role('comms'));

create function public.keep_series_text(event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.has_role('events') or public.has_role('comms')) then
    raise exception 'Only Events and Comms decide about the text of a series' using errcode = '42501';
  end if;
  if not exists (select 1 from public.events where id = event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  insert into public.event_series_text_decisions as d (event_id, decided_by) values (event, auth.jwt() ->> 'email')
  on conflict (event_id) do update set decided_at = now(), decided_by = excluded.decided_by;
end;
$$;
revoke all on function public.keep_series_text(uuid) from public, anon;
grant execute on function public.keep_series_text(uuid) to authenticated, service_role;

do $$
declare
  wipe text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
begin
  if position('''event_series_texts'',' in wipe) = 0 then
    raise exception 'staging_wipe_lists() looks different than expected';
  end if;
  execute replace(wipe, '''event_series_texts'',', '''event_series_texts'', ''event_series_text_decisions'',');
end;
$$;
