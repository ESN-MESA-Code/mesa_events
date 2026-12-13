-- ============================================================
-- MESA Events Platform – participant feedback (2026-12-13, M2 data layer)
--
-- * participants.attendee_key: a random key the participant's browser
--   makes at its first check-in and sends with every check-in (public.
--   sign_in() takes it as a new last parameter, default null, so the
--   current form keeps working). Kiosk check-ins never store one (the
--   organiser's device is not the participant's browser).
-- * event_feedback: one rating (1–5) and an optional "What could be
--   better?" per attendance row, overwritten until 7 days after the event;
--   `verified` is false when the browser's key is not the row's key (the
--   unrecognised-browser flow). Read only by the event's OC and executives
--   through event_feedback_summary() (average and distribution hidden
--   below 3 responses).
-- * The /feedback page: feedback_open_events(key) and
--   feedback_recent_events() for anon; feedback_event_names(),
--   feedback_claim() and feedback_submit() only for the server (service
--   role, app/api/feedback), which passes a keyed hash of the visitor's IP
--   for the rate limits (feedback_throttle). A thank-you becomes sugar
--   notes with source 'participant' (one per chosen OC member, one batch).
-- * Retention: feedback_anonymise() (daily) drops participant_id and
--   attendee_key from feedback, and the participant link of participant
--   notes, once an event of an earlier semester is closed for feedback.
--
-- down: supabase/rollback/20261213_appreciation.down.sql (all six, newest first)
-- ============================================================

-- ── The attendee key ────────────────────────────────────────────────────────
alter table public.participants add column attendee_key uuid;
create index participants_attendee_key_idx on public.participants(attendee_key) where attendee_key is not null;
comment on column public.participants.attendee_key is 'Random key of the participant''s browser (pseudonymous, links check-ins and feedback); null for kiosk check-ins.';

drop function public.sign_in(uuid, text, text, text, text, text, text, text, boolean, boolean);
create or replace function public.sign_in(
  event uuid,
  first_name text,
  last_name text,
  notice_version text,
  terms_version text,
  nationality text default null,
  university text default null,
  exchange_program text default null,
  esn_card boolean default null,
  kiosk boolean default false,
  attendee_key uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  nat text := nullif(nationality, '');
  uni text := nullif(university, '');
  prog text := nullif(exchange_program, '');
begin
  if not public.event_accepts_signins(event) then
    raise exception 'This attendance list is not open for sign-ins' using errcode = '42501';
  end if;
  if kiosk and not public.is_list_organiser(event) then
    raise exception 'Only the event''s organisers record sign-ins on their device' using errcode = '42501';
  end if;
  if nat !~ '^[A-Z]{2}$'
     or uni not in ('LMU', 'TUM', 'Other')
     or prog not in ('Erasmus+', 'LMUexchange', 'Full-time degree', 'Other') then
    raise exception 'Unknown answer' using errcode = '23514';
  end if;

  insert into public.participants (event_id, first_name, last_name, entry_method, recorded_by, notice_version, terms_version, attendee_key)
  values (
    event, first_name, last_name,
    case when kiosk then 'kiosk' else 'self' end,
    case when kiosk then public.auth_email() end,
    notice_version, terms_version,
    case when kiosk then null else sign_in.attendee_key end
  );

  insert into public.event_stats as s (event_id, question, answer, total)
  values
    (event, 'nationality', coalesce(nat, 'not_given'), 1),
    (event, 'university', coalesce(uni, 'not_given'), 1),
    (event, 'exchange_program', coalesce(prog, 'not_given'), 1),
    (event, 'esn_card', case esn_card when true then 'yes' when false then 'no' else 'not_given' end, 1)
  on conflict (event_id, question, answer) do update set total = s.total + 1;
end;
$$;
revoke all on function public.sign_in(uuid, text, text, text, text, text, text, text, boolean, boolean, uuid) from public;
grant execute on function public.sign_in(uuid, text, text, text, text, text, text, text, boolean, boolean, uuid) to anon, authenticated;

-- ── Feedback ────────────────────────────────────────────────────────────────
create table public.event_feedback (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events(id) on delete cascade,
  -- Dropped after the semester (feedback_anonymise()).
  participant_id uuid references public.participants(id) on delete set null,
  attendee_key   uuid,
  rating         smallint not null constraint event_feedback_rating_check check (rating between 1 and 5),
  improve_text   text constraint event_feedback_improve_check check (improve_text = btrim(improve_text) and length(improve_text) between 1 and 1000),
  -- false: given through the unrecognised-browser flow for a row with another key.
  verified       boolean not null default true,
  anonymised_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index event_feedback_event_idx on public.event_feedback(event_id);
-- One rating per attendance row (a verified one), and one per row and browser for unverified ones.
create unique index event_feedback_verified_idx on public.event_feedback(participant_id) where verified and participant_id is not null;
create unique index event_feedback_unverified_idx on public.event_feedback(participant_id, attendee_key) where not verified and participant_id is not null;
create trigger event_feedback_updated_at before update on public.event_feedback for each row execute function public.set_updated_at();

-- Rate limits of the public feedback flow: one row per counted request.
create table public.feedback_throttle (
  bucket text not null constraint feedback_throttle_bucket_check check (length(bucket) <= 200),
  at     timestamptz not null default now()
);
create index feedback_throttle_idx on public.feedback_throttle(bucket, at);

alter table public.event_feedback enable row level security;
alter table public.feedback_throttle enable row level security;
revoke all on public.event_feedback, public.feedback_throttle from anon, authenticated;

-- Counts a request in `bucket`; refuses (MS429) beyond `max_count` per `per`.
create or replace function private.count_feedback_request(bucket text, max_count integer, per interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if bucket is null then
    return;
  end if;
  delete from public.feedback_throttle t where t.at < now() - interval '1 day';
  if (select count(*) from public.feedback_throttle t where t.bucket = count_feedback_request.bucket and t.at > now() - per) >= max_count then
    raise exception 'Too many requests – please try again later' using errcode = 'MS429';
  end if;
  insert into public.feedback_throttle (bucket) values (count_feedback_request.bucket);
end;
$$;
revoke all on function private.count_feedback_request(text, integer, interval) from public, anon, authenticated;

-- An event takes feedback from its start until 7 days after it (not drafts,
-- cancelled or dropped events).
create or replace function private.feedback_open(event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = event and e.status not in ('draft', 'cancelled', 'dropped')
      and e.starts_at <= now() and now() <= coalesce(e.ends_at, e.starts_at) + interval '7 days'
  );
$$;
revoke all on function private.feedback_open(uuid) from public, anon, authenticated;

-- The event's active OCs as thank-you recipients: [{id, first_name}].
create or replace function private.event_oc_first_names(event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'first_name', private.first_name(p.full_name, p.email)) order by private.first_name(p.full_name, p.email)), '[]'::jsonb)
  from public.assignments a join public.profiles p on p.id = a.profile_id
  where a.event_id = event and a.role = 'oc' and a.status = 'active';
$$;
revoke all on function private.event_oc_first_names(uuid) from public, anon, authenticated;

create or replace function private.require_feedback_flag()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.feature_enabled('appreciation') then
    raise exception 'Feedback is not open yet' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_feedback_flag() from public, anon, authenticated;

-- ── The /feedback page ──────────────────────────────────────────────────────
-- Recognised browser: events this key checked in to in the last 14 days that
-- still take feedback, newest first; rated ones only with include_rated.
create or replace function public.feedback_open_events(attendee uuid, include_rated boolean default false)
returns table (event_id uuid, title text, slug text, starts_at timestamptz, ends_at timestamptz, family text, category text,
               closes_at timestamptz, oc jsonb, my_rating smallint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_feedback_flag();
  return query
  select e.id, e.title, e.slug, e.starts_at, e.ends_at, coalesce(c.family, 'social'), c.name,
         coalesce(e.ends_at, e.starts_at) + interval '7 days',
         private.event_oc_first_names(e.id),
         (select f.rating from public.event_feedback f where f.event_id = e.id and f.attendee_key = attendee order by f.updated_at desc limit 1)
  from public.events e
  left join public.event_categories c on c.id = e.category_id
  where attendee is not null
    and exists (select 1 from public.participants p where p.event_id = e.id and p.attendee_key = attendee)
    and e.starts_at > now() - interval '14 days'
    and private.feedback_open(e.id)
    and (include_rated or not exists (select 1 from public.event_feedback f where f.event_id = e.id and f.attendee_key = attendee))
  order by e.starts_at desc;
end;
$$;

-- Unrecognised browser: "Were you at one of these?" – events of the last 7
-- days with check-ins that still take feedback.
create or replace function public.feedback_recent_events()
returns table (event_id uuid, title text, slug text, starts_at timestamptz, family text, category text, oc jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_feedback_flag();
  return query
  select e.id, e.title, e.slug, e.starts_at, coalesce(c.family, 'social'), c.name, private.event_oc_first_names(e.id)
  from public.events e
  left join public.event_categories c on c.id = e.category_id
  where e.starts_at > now() - interval '7 days'
    and private.feedback_open(e.id)
    and exists (select 1 from public.participants p where p.event_id = e.id)
  order by e.starts_at desc;
end;
$$;

-- Unrecognised browser, picking their own name (server only). Exposure kept
-- small: at least 2 letters of the first name, first name + initial of the
-- last name, at most 10 matches, 30 searches per hour per IP and per key,
-- only events of the last 7 days that still take feedback.
create or replace function public.feedback_event_names(event uuid, prefix text, attendee uuid, ip_hash text)
returns table (participant_id uuid, label text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  q text := lower(extensions.unaccent(btrim(coalesce(prefix, ''))));
begin
  perform private.require_feedback_flag();
  if attendee is null or coalesce(ip_hash, '') = '' then
    raise exception 'Missing browser key' using errcode = '22023';
  end if;
  perform private.count_feedback_request('names:ip:' || ip_hash, 30, interval '1 hour');
  perform private.count_feedback_request('names:key:' || attendee, 30, interval '1 hour');
  if length(q) < 2 then
    raise exception 'Type at least 2 letters of your first name' using errcode = '22023';
  end if;
  if not exists (select 1 from public.events e where e.id = event and e.starts_at > now() - interval '7 days') or not private.feedback_open(event) then
    raise exception 'This event no longer takes feedback' using errcode = '22023';
  end if;
  return query
  select p.id, btrim(p.first_name) || ' ' || upper(left(btrim(p.last_name), 1)) || '.'
  from public.participants p
  where p.event_id = event
    and lower(extensions.unaccent(btrim(p.first_name))) like replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by 2, p.created_at
  limit 10;
end;
$$;

-- Links this browser's key to a picked attendance row (server only):
-- 'linked' (the row had no key), 'already_yours' (same key, or the key is
-- already linked to another row of this event), 'unverified' (the row has
-- another key: feedback is accepted but flagged).
create or replace function public.feedback_claim(event uuid, participant uuid, attendee uuid, ip_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.participants;
begin
  perform private.require_feedback_flag();
  if attendee is null or coalesce(ip_hash, '') = '' then
    raise exception 'Missing browser key' using errcode = '22023';
  end if;
  perform private.count_feedback_request('claim:ip:' || ip_hash, 10, interval '1 hour');
  perform private.count_feedback_request('claim:key:' || attendee, 10, interval '1 hour');
  if not exists (select 1 from public.events e where e.id = event and e.starts_at > now() - interval '7 days') or not private.feedback_open(event) then
    raise exception 'This event no longer takes feedback' using errcode = '22023';
  end if;
  select * into p from public.participants x where x.id = participant and x.event_id = event for update;
  if not found then
    raise exception 'Not on this event''s list' using errcode = '22023';
  end if;
  if p.attendee_key = attendee
     or exists (select 1 from public.participants x where x.event_id = event and x.attendee_key = attendee) then
    return 'already_yours';
  end if;
  if p.attendee_key is null then
    update public.participants set attendee_key = attendee where id = p.id;
    return 'linked';
  end if;
  return 'unverified';
end;
$$;

-- Rating, "What could be better?" and a thank-you (server only). Every part
-- is optional, but text needs a rating first. `participant`: the row picked
-- in the unrecognised flow (else the row with this key). `thanks_to`: OC
-- member ids (empty = the whole OC); public thank-yous wait for an OC's OK.
-- A filled honeypot is answered like a success and stores nothing.
-- Errors: MS429 too many requests; 22023 invalid (message says what).
create or replace function public.feedback_submit(
  event uuid,
  attendee uuid,
  ip_hash text,
  rating smallint default null,
  improve text default null,
  thanks text default null,
  thanks_to uuid[] default null,
  thanks_public boolean default true,
  sign_as text default null,
  participant uuid default null,
  honeypot text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.participants;
  is_verified boolean;
  fb public.event_feedback;
  better text := nullif(btrim(coalesce(improve, '')), '');
  note_text text := nullif(btrim(coalesce(thanks, '')), '');
  who text := nullif(left(btrim(coalesce(sign_as, '')), 40), '');
  recipients uuid[];
  batch uuid;
  notes integer := 0;
begin
  perform private.require_feedback_flag();
  if coalesce(honeypot, '') <> '' then
    return jsonb_build_object('ok', true, 'verified', false, 'rated', false, 'notes', 0);
  end if;
  if attendee is null or coalesce(ip_hash, '') = '' then
    raise exception 'Missing browser key' using errcode = '22023';
  end if;
  perform private.count_feedback_request('submit:ip:' || ip_hash, 60, interval '1 hour');
  perform private.count_feedback_request('submit:key:' || attendee, 20, interval '1 hour');
  if not private.feedback_open(event) then
    raise exception 'This event no longer takes feedback' using errcode = '22023';
  end if;
  if participant is not null then
    select * into p from public.participants x where x.id = participant and x.event_id = event;
  else
    select * into p from public.participants x where x.event_id = event and x.attendee_key = attendee order by x.created_at limit 1;
  end if;
  if p.id is null then
    raise exception 'We could not find your check-in at this event' using errcode = '22023';
  end if;
  is_verified := p.attendee_key is not distinct from attendee;
  if rating is not null and rating not between 1 and 5 then
    raise exception 'Rate from 1 to 5' using errcode = '22023';
  end if;
  if length(better) > 1000 then
    raise exception 'Keep it to 1000 characters' using errcode = '22023';
  end if;

  -- The rating row of this check-in (verified) or of this browser (unverified).
  select * into fb from public.event_feedback f
  where f.participant_id = p.id and f.verified = is_verified and (is_verified or f.attendee_key = attendee)
  for update;
  if rating is not null or better is not null then
    if fb.id is null and rating is null then
      raise exception 'Choose a face first' using errcode = '22023';
    end if;
    if fb.id is null then
      insert into public.event_feedback (event_id, participant_id, attendee_key, rating, improve_text, verified)
      values (event, p.id, attendee, rating, better, is_verified)
      returning * into fb;
    else
      update public.event_feedback f set
        rating = coalesce(feedback_submit.rating, f.rating),
        improve_text = coalesce(better, f.improve_text),
        attendee_key = attendee
      where f.id = fb.id
      returning * into fb;
    end if;
  end if;

  if note_text is not null then
    if length(note_text) > 500 then
      raise exception 'Keep your thank-you to 500 characters' using errcode = '22023';
    end if;
    if (select count(distinct coalesce(n.batch_id, n.id)) from public.sugar_notes n
        where n.author_participant_id = p.id and n.event_id = event) >= 3 then
      raise exception 'You have already thanked this team 3 times – they got it!' using errcode = 'MS429';
    end if;
    select array_agg(a.profile_id order by a.created_at) into recipients
    from public.assignments a
    where a.event_id = event and a.role = 'oc' and a.status = 'active'
      and (coalesce(cardinality(thanks_to), 0) = 0 or a.profile_id = any (thanks_to));
    if coalesce(cardinality(recipients), 0) = 0 then
      raise exception 'Choose someone from the OC' using errcode = '22023';
    end if;
    if cardinality(recipients) > 1 then
      batch := gen_random_uuid();
    end if;
    insert into public.sugar_notes (author_participant_id, author_display_name, is_anonymous, recipient_member_id, visibility, status,
                                    body, event_id, source, semester, batch_id)
    select p.id, who, false, r, case when coalesce(thanks_public, true) then 'public' else 'private' end::public.sugar_visibility,
           case when coalesce(thanks_public, true) then 'pending' else 'visible' end::public.sugar_status,
           note_text, event, 'participant', public.semester_of(now()), batch
    from unnest(recipients) r;
    get diagnostics notes = row_count;
  end if;

  return jsonb_build_object('ok', true, 'verified', is_verified, 'rated', fb.id is not null, 'notes', notes);
end;
$$;

-- ── For the OC and the Board ────────────────────────────────────────────────
-- Ratings and comments of an event: its active OC and executives. Average
-- and distribution only from 3 responses (verified and unverified apart).
create or replace function public.event_feedback_summary(event uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count integer;
  u_count integer;
begin
  if not (public.is_event_oc(event) or public.is_executive()) then
    raise exception 'Only the event''s OC and the Board see its feedback' using errcode = '42501';
  end if;
  select count(*) filter (where f.verified), count(*) filter (where not f.verified) into v_count, u_count
  from public.event_feedback f where f.event_id = event;
  return jsonb_build_object(
    'responses', v_count + u_count,
    'verified', jsonb_build_object(
      'count', v_count,
      'average', case when v_count >= 3 then (select round(avg(f.rating), 2) from public.event_feedback f where f.event_id = event and f.verified) end,
      'distribution', case when v_count >= 3 then (
        select jsonb_object_agg(s.r, (select count(*) from public.event_feedback f where f.event_id = event and f.verified and f.rating = s.r))
        from generate_series(1, 5) s (r)) end
    ),
    'unverified', jsonb_build_object(
      'count', u_count,
      'average', case when u_count >= 3 then (select round(avg(f.rating), 2) from public.event_feedback f where f.event_id = event and not f.verified) end
    ),
    'hidden_below', 3,
    -- Comments without their rating, oldest first.
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object('text', f.improve_text, 'verified', f.verified, 'created_at', f.created_at) order by f.created_at)
      from public.event_feedback f where f.event_id = event and f.improve_text is not null
    ), '[]'::jsonb)
  );
end;
$$;

-- ── Retention ───────────────────────────────────────────────────────────────
-- After the semester (once the event no longer takes feedback): no link from
-- a rating or a participant note back to the check-in or the browser.
create or replace function public.feedback_anonymise()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.event_feedback f set participant_id = null, attendee_key = null, anonymised_at = now()
  from public.events e
  where e.id = f.event_id and f.anonymised_at is null
    and public.semester_of(e.starts_at) <> public.semester_of(now())
    and coalesce(e.ends_at, e.starts_at) + interval '7 days' < now();
  get diagnostics n = row_count;
  update public.sugar_notes s set author_participant_id = null
  where s.source = 'participant' and s.author_participant_id is not null and s.semester <> public.semester_of(now())
    and s.created_at < now() - interval '7 days';
  return n;
end;
$$;
select cron.schedule('anonymise-feedback', '50 3 * * *', 'select public.feedback_anonymise()');

-- ── Grants ──────────────────────────────────────────────────────────────────
revoke all on function public.feedback_open_events(uuid, boolean) from public;
revoke all on function public.feedback_recent_events() from public;
grant execute on function public.feedback_open_events(uuid, boolean) to anon, authenticated, service_role;
grant execute on function public.feedback_recent_events() to anon, authenticated, service_role;
revoke all on function public.feedback_event_names(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.feedback_claim(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.feedback_submit(uuid, uuid, text, smallint, text, text, uuid[], boolean, text, uuid, text) from public, anon, authenticated;
grant execute on function public.feedback_event_names(uuid, text, uuid, text) to service_role;
grant execute on function public.feedback_claim(uuid, uuid, uuid, text) to service_role;
grant execute on function public.feedback_submit(uuid, uuid, text, smallint, text, text, uuid[], boolean, text, uuid, text) to service_role;
revoke all on function public.event_feedback_summary(uuid) from public, anon;
grant execute on function public.event_feedback_summary(uuid) to authenticated;
revoke all on function public.feedback_anonymise() from public, anon, authenticated;
