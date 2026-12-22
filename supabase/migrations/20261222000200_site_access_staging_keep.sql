-- ============================================================
-- MESA Events Platform – "Reset demo data" keeps the website's lock (2026-12-22)
--
-- public.site_access (20261221100000, the website's password until launch)
-- had no decision in private.staging_wipe_lists(), so the staging reset
-- refused ("no decision for table(s) site_access"). It is a setting, not demo
-- data: kept, like app_settings.
-- ============================================================

do $$
declare
  def text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
  changed text := replace(def, '''app_settings'', ', '''app_settings'', ''site_access'', ');
begin
  if changed = def then
    raise exception 'app_settings not found in the keep list of staging_wipe_lists';
  end if;
  execute changed;
end;
$$;
