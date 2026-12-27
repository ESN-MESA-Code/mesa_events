-- ============================================================
-- MESA Events Platform – links in a description (2026-12-27)
--
-- The route of a hike, the page to buy a ticket or to reserve gear: a description has its own place for links, each with
-- a name. Field "links", one per line: "Route | https://…" (lib/description/template.ts, descriptionLinks()).
-- It is part of the published text and of what the website may show. Only the two functions with the list of fields change.
-- ============================================================
do $$
declare
  save text := pg_get_functiondef('public.save_description'::regproc);
  site text := pg_get_functiondef('private.site_event_details'::regproc);
  save_anchor constant text := '''hook'',''intro'',''program'',''bring'',';
  site_anchor constant text := '''bring'', d.approved_fields ->> ''bring'',';
begin
  if position(save_anchor in save) = 0 or position(site_anchor in site) = 0 then
    raise exception 'save_description() or site_event_details() looks different than expected';
  end if;
  execute replace(save, save_anchor, save_anchor || '''links'',');
  execute replace(site, site_anchor, site_anchor || E'\n    ''links'', d.approved_fields ->> ''links'',');
end;
$$;
