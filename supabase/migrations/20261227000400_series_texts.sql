-- ============================================================
-- MESA Events Platform – one description text per series (2026-12-27)
--
-- A new run started from the last run's description, good or bad. Now a series keeps one text to start from:
--
-- * event_series_texts – one row per series (event_formats): the words of the description template (lib/description/
--   template.ts, SERIES_TEXT_FIELDS). Never a date, time, place or price: those are each event's own. What is new each
--   time is a gap, "[fill in: train time]", which has to be filled in before a description can be submitted;
-- * members read it; Events and Comms write it (save_series_text()). Published descriptions stay as they were;
-- * a merged series gives its text to the other one if that has none.
--
-- Only adds; merge_formats() is replaced.
-- ============================================================

create table public.event_series_texts (
  format_id uuid primary key references public.event_formats(id) on delete cascade,
  fields jsonb not null check (jsonb_typeof(fields) = 'object' and length(fields::text) <= 20000),
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.event_series_texts enable row level security;
revoke all on public.event_series_texts from public, anon, authenticated;
grant select on public.event_series_texts to authenticated;
grant select, insert, update, delete on public.event_series_texts to service_role;
create policy "Members read the texts of the series" on public.event_series_texts for select to authenticated using (public.is_workspace_member());

-- Null takes the text away: new runs start from the last one again.
create function public.save_series_text(series uuid, words jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.has_role('events') or public.has_role('comms')) then
    raise exception 'Only Events and Comms change the text of a series' using errcode = '42501';
  end if;
  if not exists (select 1 from public.event_formats where id = series) then
    raise exception 'This series does not exist any more' using errcode = '22023';
  end if;
  if words is null then
    delete from public.event_series_texts where format_id = series;
    return;
  end if;
  insert into public.event_series_texts as t (format_id, fields, updated_by)
  values (series, words - array['title', 'dateIso', 'time', 'venue', 'meeting', 'meetingTime', 'price', 'esncardPrice'], auth.jwt() ->> 'email')
  on conflict (format_id) do update set fields = excluded.fields, updated_by = excluded.updated_by, updated_at = now();
end;
$$;
revoke all on function public.save_series_text(uuid, jsonb) from public, anon;
grant execute on function public.save_series_text(uuid, jsonb) to authenticated, service_role;

do $$
declare
  def text := pg_get_functiondef('public.merge_formats(uuid, uuid)'::regprocedure);
  wipe text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
  anchor constant text := '  update public.events set format_id = into_format where format_id = from_format;';
begin
  if position(anchor in def) = 0 or position('''event_series'',' in wipe) = 0 then
    raise exception 'merge_formats() or staging_wipe_lists() looks different than expected';
  end if;
  execute replace(def, anchor, '  update public.event_series_texts set format_id = into_format where format_id = from_format and not exists (select 1 from public.event_series_texts where format_id = into_format);' || E'\n' || anchor);
  execute replace(wipe, '''event_series'',', '''event_series'', ''event_series_texts'',');
end;
$$;
