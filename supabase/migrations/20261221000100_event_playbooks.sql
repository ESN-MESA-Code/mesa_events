-- ============================================================
-- MESA Events Platform – the event's playbook: notes for the next organisers
-- (2026-12-21)
--
-- Every run of an event leaves what the next OC needs: what went well, what
-- went wrong, what to do next time, the materials it takes and the prep work
-- with how long before the event each step starts. The next run of the same
-- format (or the same name) shows it on its Playbook tab, and can take over
-- the materials and prep list as its own checklist.
--
-- * event_playbooks – one per event; written by its OC and helpers or the
--   Events team (save_event_playbook()), read by everyone who can read the
--   event (organisers, teams): it is written for the next organisers, not
--   for participants. No participant names; the participants' own comments
--   stay with the OC and the Board (event_feedback_summary) unless the OC
--   copies a point into the notes.
-- * event_playbook_facts() – what the app already knows about a run
--   (headcount, team, rating, money spent and on what, how early the
--   description went out, the hand-in report), for the same readers.
-- ============================================================

create table public.event_playbooks (
  event_id            uuid primary key references public.events(id) on delete cascade,
  -- Would you run it again? again = as it was, changes = with the changes below, not_again.
  verdict             text constraint event_playbooks_verdict_check check (verdict in ('again', 'changes', 'not_again')),
  went_well           text not null default '' constraint event_playbooks_went_well_check check (length(went_well) <= 2000),
  went_wrong          text not null default '' constraint event_playbooks_went_wrong_check check (length(went_wrong) <= 2000),
  recommendations     text not null default '' constraint event_playbooks_recommendations_check check (length(recommendations) <= 2000),
  -- [{"name": "Name tags", "qty": "40", "note": "office cupboard", "ready": false}]
  materials           jsonb not null default '[]' constraint event_playbooks_materials_check check (jsonb_typeof(materials) = 'array' and jsonb_array_length(materials) <= 80),
  -- [{"task": "Book the room", "lead_days": 21, "done": false}] – lead_days before the start, 0 = on the day.
  prep                jsonb not null default '[]' constraint event_playbooks_prep_check check (jsonb_typeof(prep) = 'array' and jsonb_array_length(prep) <= 80),
  helpers_recommended smallint constraint event_playbooks_helpers_check check (helpers_recommended between 0 and 50),
  contacts            text not null default '' constraint event_playbooks_contacts_check check (length(contacts) <= 1000),
  money_note          text not null default '' constraint event_playbooks_money_check check (length(money_note) <= 1000),
  -- Where the lists came from (another run's playbook), when taken over.
  copied_from         uuid references public.events(id) on delete set null,
  created_at          timestamptz not null default now(),
  created_by          text,
  updated_at          timestamptz not null default now(),
  updated_by          text
);
create trigger event_playbooks_updated_at before update on public.event_playbooks for each row execute function public.set_updated_at();
create trigger log_event_playbooks after insert or update on public.event_playbooks for each row execute function private.log_row_change();

alter table public.event_playbooks enable row level security;
create policy "Who reads the event reads its playbook"
  on public.event_playbooks for select to authenticated
  using (public.can_read_event(event_id));
revoke insert, update, delete, truncate on public.event_playbooks from anon, authenticated;
revoke all on public.event_playbooks from anon;

-- The lists, cleaned: trimmed texts, empty rows dropped, limits enforced.
create or replace function private.playbook_materials(items jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  out jsonb := '[]';
  it jsonb;
  n text;
begin
  if items is null or jsonb_typeof(items) <> 'array' then return '[]'; end if;
  for it in select value from jsonb_array_elements(items) loop
    n := trim(coalesce(it->>'name', ''));
    continue when n = '';
    if length(n) > 200 or length(coalesce(it->>'qty', '')) > 40 or length(coalesce(it->>'note', '')) > 300 then
      raise exception 'A material is too long (name 200, amount 40, note 300 characters)' using errcode = '22023';
    end if;
    out := out || jsonb_build_array(jsonb_build_object(
      'name', n, 'qty', trim(coalesce(it->>'qty', '')), 'note', trim(coalesce(it->>'note', '')),
      'ready', coalesce((it->>'ready')::boolean, false)));
  end loop;
  if jsonb_array_length(out) > 80 then raise exception 'At most 80 materials' using errcode = '22023'; end if;
  return out;
end;
$$;

create or replace function private.playbook_prep(items jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  out jsonb := '[]';
  it jsonb;
  t text;
  d integer;
begin
  if items is null or jsonb_typeof(items) <> 'array' then return '[]'; end if;
  for it in select value from jsonb_array_elements(items) loop
    t := trim(coalesce(it->>'task', ''));
    continue when t = '';
    if length(t) > 300 then raise exception 'A prep step is too long (300 characters)' using errcode = '22023'; end if;
    d := coalesce((it->>'lead_days')::integer, 0);
    if d < 0 or d > 180 then raise exception 'A prep step starts 0 to 180 days before the event' using errcode = '22023'; end if;
    out := out || jsonb_build_array(jsonb_build_object('task', t, 'lead_days', d, 'done', coalesce((it->>'done')::boolean, false)));
  end loop;
  if jsonb_array_length(out) > 80 then raise exception 'At most 80 prep steps' using errcode = '22023'; end if;
  -- Earliest first.
  return coalesce((select jsonb_agg(value order by (value->>'lead_days')::integer desc, ord) from jsonb_array_elements(out) with ordinality as x(value, ord)), '[]');
end;
$$;
revoke all on function private.playbook_materials(jsonb) from public;
revoke all on function private.playbook_prep(jsonb) from public;

-- The whole playbook in one go (the tab saves it as one form; ticks too).
create or replace function public.save_event_playbook(
  event uuid, verdict text default null, went_well text default '', went_wrong text default '', recommendations text default '',
  materials jsonb default '[]', prep jsonb default '[]', helpers_recommended integer default null,
  contacts text default '', money_note text default '', copied_from uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.is_event_staff(event) or public.has_role('events')) then
    raise exception 'Only the event''s OC and helpers (or the Events team) write its playbook' using errcode = '42501';
  end if;
  if e.status in ('dropped', 'draft') then
    raise exception 'This event is not planned' using errcode = '22023';
  end if;
  if copied_from is not null and not public.can_read_event(copied_from) then
    raise exception 'No such event to copy from' using errcode = '22023';
  end if;
  insert into public.event_playbooks as p (event_id, verdict, went_well, went_wrong, recommendations, materials, prep,
                                           helpers_recommended, contacts, money_note, copied_from, created_by, updated_by)
  values (event, nullif(verdict, ''), trim(coalesce(went_well, '')), trim(coalesce(went_wrong, '')), trim(coalesce(recommendations, '')),
          private.playbook_materials(materials), private.playbook_prep(prep), helpers_recommended,
          trim(coalesce(contacts, '')), trim(coalesce(money_note, '')), copied_from, public.auth_email(), public.auth_email())
  on conflict (event_id) do update set
    verdict = excluded.verdict, went_well = excluded.went_well, went_wrong = excluded.went_wrong,
    recommendations = excluded.recommendations, materials = excluded.materials, prep = excluded.prep,
    helpers_recommended = excluded.helpers_recommended, contacts = excluded.contacts, money_note = excluded.money_note,
    copied_from = coalesce(excluded.copied_from, p.copied_from), updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.save_event_playbook(uuid, text, text, text, text, jsonb, jsonb, integer, text, text, uuid) from public, anon;
grant execute on function public.save_event_playbook(uuid, text, text, text, text, jsonb, jsonb, integer, text, text, uuid) to authenticated;

-- What the app already knows about a run, for whoever reads the event. No
-- names; the rating only from 3 verified responses (as the Feedback tab);
-- money from the registered receipts (what and where, not who).
-- private.playbook_facts() also feeds the event's Drive workspace (the job runs as the service role).
create or replace function private.playbook_facts(event uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e public.events;
  v_count integer;
begin
  select * into e from public.events where id = event;
  if not found then return null; end if;
  select count(*) into v_count from public.event_feedback f where f.event_id = event and f.verified;
  return jsonb_build_object(
    'headcount', (select l.headcount from public.attendance_lists l where l.event_id = event),
    'signed_in', (select count(*) from public.participants p where p.event_id = event),
    'capacity', e.capacity,
    'price_cents', e.price_cents,
    'helpers_needed', e.helpers_needed,
    'ocs', (select count(*) from public.assignments a where a.event_id = event and a.status = 'active' and a.role = 'oc'),
    'helpers', (select count(*) from public.assignments a where a.event_id = event and a.status = 'active' and a.role = 'helper'),
    'dropped_out', (select count(*) from public.assignments a where a.event_id = event and a.status = 'dropped_out'),
    'feedback_count', v_count,
    'rating', case when v_count >= 3 then (select round(avg(f.rating), 1) from public.event_feedback f where f.event_id = event and f.verified) end,
    'spent_cents', (select coalesce(sum(r.amount_cents), 0) from public.receipts r where r.event_id = event),
    'purchases', coalesce((
      select jsonb_agg(jsonb_build_object('vendor', r.vendor, 'what', r.description, 'cents', r.amount_cents, 'kind', r.expense_kind) order by r.amount_cents desc)
      from public.receipts r where r.event_id = event
    ), '[]'::jsonb),
    'description_published_at', (select d.published_at from public.descriptions d where d.event_id = event),
    'report', (
      select jsonb_build_object('goals_reached', r.goals_reached, 'went_well', r.went_well, 'could_be_better', r.could_be_better)
      from public.event_reports r where r.event_id = event
    )
  );
end;
$$;
revoke all on function private.playbook_facts(uuid) from public, anon, authenticated;

create or replace function public.event_playbook_facts(event uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.events where id = event) or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  return private.playbook_facts(event);
end;
$$;
revoke all on function public.event_playbook_facts(uuid) from public, anon;
grant execute on function public.event_playbook_facts(uuid) to authenticated;
