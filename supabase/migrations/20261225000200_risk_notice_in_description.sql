-- ============================================================
-- The risk notice is part of the description (2026-12-25).
--
-- The OC writes it with the rest of the description ('riskNotice' in
-- descriptions.fields), Comms reviews it with the rest, and the attendance
-- form shows it. attendance_lists.risk_notice stays as the text in force –
-- what participants see and agree to – but only the description sets it:
--   * once Comms approved a version, the notice of the approved version;
--   * before that, what the OC wrote (better than no notice at all).
-- Fixed once someone signed in, now on the description's field.
-- ============================================================

-- Existing notices move into the descriptions (into the approved version too:
-- participants were shown them). An event without a description keeps its
-- notice on the list; the editor starts from it.
update public.descriptions d
set fields = d.fields || jsonb_build_object('riskNotice', l.risk_notice),
    approved_fields = case when d.approved_fields is null then null else d.approved_fields || jsonb_build_object('riskNotice', l.risk_notice) end
from public.attendance_lists l
where l.event_id = d.event_id and l.risk_notice is not null;

-- The notice a description puts in force; null: none, or the description does not say (never written with this field).
create or replace function private.description_risk_notice(d public.descriptions)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(trim(coalesce(d.approved_fields, d.fields) ->> 'riskNotice'), '');
$$;
revoke all on function private.description_risk_notice(public.descriptions) from public, anon, authenticated;

create or replace function private.guard_risk_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  said text := nullif(trim(new.fields ->> 'riskNotice'), '');
  before text := case when tg_op = 'UPDATE' then nullif(trim(old.fields ->> 'riskNotice'), '') end;
  in_force text;
begin
  if length(said) > 2000 then
    raise exception 'The risk notice is longer than 2,000 characters' using errcode = '22023';
  end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' or said is not distinct from before
     or not exists (select 1 from public.participants p where p.event_id = new.event_id) then
    return new;
  end if;
  select l.risk_notice into in_force from public.attendance_lists l where l.event_id = new.event_id;
  if said is distinct from in_force then
    raise exception 'The risk notice cannot change once people have signed in' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_risk_notice() from public, anon, authenticated;
create trigger guard_risk_notice before insert or update of fields on public.descriptions
  for each row execute function private.guard_risk_notice();

create or replace function private.sync_risk_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.approved_fields, new.fields) ? 'riskNotice' then
    update public.attendance_lists l set risk_notice = private.description_risk_notice(new)
    where l.event_id = new.event_id
      and l.risk_notice is distinct from private.description_risk_notice(new)
      and not exists (select 1 from public.participants p where p.event_id = new.event_id);
  end if;
  return null;
end;
$$;
revoke all on function private.sync_risk_notice() from public, anon, authenticated;
create trigger sync_risk_notice after insert or update of fields, approved_fields on public.descriptions
  for each row execute function private.sync_risk_notice();

-- On the list itself nobody edits it any more: the only change it accepts is the description's.
do $$
declare
  def text := pg_get_functiondef('public.guard_attendance_list'::regproc);
  old_check text := $q$  if new.risk_notice is distinct from old.risk_notice
     and exists (select 1 from public.participants p where p.event_id = old.event_id) then
    raise exception 'The risk notice cannot change once people have signed in' using errcode = '42501';
  end if;$q$;
begin
  if position(old_check in def) = 0 then
    raise exception 'guard_attendance_list() looks different than expected';
  end if;
  execute replace(def, old_check, $q$  if new.risk_notice is distinct from old.risk_notice then
    if exists (select 1 from public.participants p where p.event_id = old.event_id) then
      raise exception 'The risk notice cannot change once people have signed in' using errcode = '42501';
    end if;
    if not exists (select 1 from public.descriptions d where d.event_id = old.event_id
                   and private.description_risk_notice(d) is not distinct from new.risk_notice) then
      raise exception 'The risk notice is written in the event''s description' using errcode = '42501';
    end if;
  end if;$q$);
end;
$$;

-- Saving the description takes the new field.
do $$
declare
  def text := pg_get_functiondef('public.save_description'::regproc);
begin
  if position('''importantHeading'',''important'',''weather'',''closing'']' in def) = 0 then
    raise exception 'save_description() looks different than expected';
  end if;
  execute replace(def, '''importantHeading'',''important'',''weather'',''closing'']', '''importantHeading'',''important'',''weather'',''closing'',''riskNotice'']');
end;
$$;
