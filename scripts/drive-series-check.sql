-- Before scripts/drive-series.sql: which series the app has already that may be one of the list. Reads only.
-- list as there: [{"category": "Weekend Trips", "name": "Prague"}, …]. A person says for each row whether it is the
-- same event; those that are go into "joined" there, by their id. "ahead" are the events that get the place by that.
with list as (select x ->> 'category' as category, x ->> 'name' as name, regexp_replace(lower(x ->> 'name'), '[^[:alnum:]]', '', 'g') as key from jsonb_array_elements('[]'::jsonb) x),
app as (select f.*, regexp_replace(lower(f.name), '[^[:alnum:]]', '', 'g') as key from public.event_formats f where f.drive_series_id is null)
select a.id, a.name as "in the app", l.category || ' / ' || l.name as "on the list", a.key = l.key as "same name",
       (select count(*) from public.events e where e.format_id = a.id) as runs,
       (select coalesce(string_agg(e.id || ' ' || e.title, '; ' order by e.starts_at), '') from public.events e
        where e.format_id = a.id and e.source = 'platform' and e.starts_at > now() and e.status not in ('cancelled', 'dropped')) as ahead
from app a join list l on a.key = l.key or (length(a.key) > 3 and length(l.key) > 3 and (position(a.key in l.key) > 0 or position(l.key in a.key) > 0))
order by 4 desc, 2, 3;
