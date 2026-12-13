-- ============================================================
-- MESA Events Platform – Sugar Board (2026-12-13, M1 data layer)
--
-- Thank-you notes between members, teams and event participants.
-- * sugar_notes: one recipient – a member (recipient_member_id) or a team
--   (recipient_team, an app_role: executive = Board, events, comms,
--   finance, hr, admin = IT, vice_president) – exactly one is set (the
--   spec's recipient_type/recipient_id, adapted to roles as teams).
--   Participant thank-yous to several OCs are one note per OC sharing a
--   batch_id (moderated together).
-- * Nobody reads the tables directly (no grants to anon / authenticated):
--   every read is a security-definer RPC that decides per viewer what they
--   may see and never returns the author of an anonymous note, except to
--   Board/HR (executive, hr) in sugar_admin_queue().
-- * Writes only through RPCs: send_sugar() (validation, rate limits,
--   initial status per the moderation table), hide, approve, decline,
--   delete own (24 h), react, report, resolve.
-- * Drawings: only the canonical SVG written by lib/sugar/svg.ts can be
--   stored (private.is_canonical_svg(), a check constraint) – a member
--   calling the RPC with their own token cannot store anything else.
--
-- down: supabase/rollback/20261213_appreciation.down.sql (all six, newest first)
-- ============================================================

create type public.sugar_status as enum ('pending', 'visible', 'hidden', 'reported', 'removed');
create type public.sugar_visibility as enum ('public', 'private');
create type public.sugar_source as enum ('member', 'participant');
create type public.sugar_reaction_kind as enum ('heart', 'clap', 'laugh', 'sparkle');

-- ── Teams (roles as teams) ──────────────────────────────────────────────────
-- Which roles can receive notes, and their board names.
create or replace function public.sugar_team_label(team public.app_role)
returns text
language sql
immutable
set search_path = ''
as $$
  select case team
    when 'executive' then 'Board'
    when 'events' then 'Events team'
    when 'comms' then 'Comms team'
    when 'finance' then 'Finance team'
    when 'hr' then 'HR team'
    when 'admin' then 'IT team'
    when 'vice_president' then 'Vice President'
  end;
$$;
revoke all on function public.sugar_team_label(public.app_role) from public;
grant execute on function public.sugar_team_label(public.app_role) to anon, authenticated, service_role;

-- Whether a member belongs to a team (Finance includes the Treasurer, as has_role()).
create or replace function private.in_team(profile uuid, team public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p join public.role_members r on r.email = p.email
    where p.id = profile and (r.role = team or (team = 'finance' and r.role = 'treasurer'))
  );
$$;
revoke all on function private.in_team(uuid, public.app_role) from public, anon, authenticated;

-- ── Canonical drawings ──────────────────────────────────────────────────────
-- Exactly what lib/sugar/svg.ts writes (keep both in step; the unit tests
-- check the TS side, tests/db/appreciation.test.ts this one):
--   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H"><path …/>…</svg>
--   <path d="…" fill="C" stroke="C" stroke-width="N" stroke-linecap="round" stroke-linejoin="round"/>
-- d: path commands, digits, spaces, '.', '-'; C: none or one of the five
-- palette colours; 1–300 paths; at most 100 KB.
create or replace function private.is_canonical_svg(svg text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  head text := '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ';
  drawn text;
  path_re text := '<path d="[MLHVCSQTAZmlhvcsqtaz][MLHVCSQTAZmlhvcsqtaz0-9 .-]*" fill="(none|#1D1B3A|#EC008C|#00AEEF|#F47B20|#7AC143)" stroke="(none|#1D1B3A|#EC008C|#00AEEF|#F47B20|#7AC143)" stroke-width="[0-9]{1,2}(\.[0-9]{1,2})?" stroke-linecap="round" stroke-linejoin="round"/>';
  paths integer;
begin
  if svg is null then
    return true;
  end if;
  if octet_length(svg) > 102400 or svg !~ '^<svg xmlns="http://www\.w3\.org/2000/svg" viewBox="0 0 [1-9][0-9]{0,3} [1-9][0-9]{0,3}">.*</svg>$' then
    return false;
  end if;
  drawn := substr(svg, strpos(svg, '">') + 2);
  drawn := left(drawn, length(drawn) - length('</svg>'));
  if left(svg, length(head)) <> head then
    return false;
  end if;
  select count(*) into paths from regexp_matches(drawn, path_re, 'g');
  return paths between 1 and 300 and regexp_replace(drawn, path_re, '', 'g') = '';
end;
$$;
revoke all on function private.is_canonical_svg(text) from public, anon, authenticated;
-- The check constraint runs as whoever writes the row: the RPCs (owner) and the service role (seed, tests).
grant execute on function private.is_canonical_svg(text) to service_role;

-- ── Notes ───────────────────────────────────────────────────────────────────
create table public.sugar_notes (
  id                    uuid primary key default gen_random_uuid(),
  -- Always stored, also when anonymous; null once the member was deleted ("A former member").
  author_member_id      uuid references public.profiles(id) on delete set null,
  -- The check-in a participant wrote from; null after the attendance list's retention.
  author_participant_id uuid references public.participants(id) on delete set null,
  -- The name a participant typed ("Sign as").
  author_display_name   text constraint sugar_notes_display_name_check check (author_display_name = btrim(author_display_name) and length(author_display_name) between 1 and 40),
  is_anonymous          boolean not null default false,
  recipient_member_id   uuid references public.profiles(id) on delete cascade,
  recipient_team        public.app_role,
  visibility            public.sugar_visibility not null default 'public',
  status                public.sugar_status not null,
  -- What a reported note goes back to when Board/HR keep it.
  status_before_report  public.sugar_status,
  body                  text not null,
  drawing_svg           text,
  drawing_alt           text constraint sugar_notes_drawing_alt_check check (drawing_alt = btrim(drawing_alt) and length(drawing_alt) between 1 and 120),
  event_id              uuid references public.events(id) on delete set null,
  source                public.sugar_source not null default 'member',
  -- "2026-2" (public.semester_of(created_at)).
  semester              text not null constraint sugar_notes_semester_check check (semester ~ '^[0-9]{4}-[12]$'),
  -- Participant notes to several OCs: one note per OC with the same batch.
  batch_id              uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint sugar_notes_one_recipient check (num_nonnulls(recipient_member_id, recipient_team) = 1),
  constraint sugar_notes_team_check check (recipient_team is null or recipient_team in ('executive', 'events', 'comms', 'finance', 'hr', 'admin', 'vice_president')),
  constraint sugar_notes_author_check check (
    (source = 'member' and author_participant_id is null and author_display_name is null)
    or (source = 'participant' and author_member_id is null and not is_anonymous)
  ),
  constraint sugar_notes_body_check check (body = btrim(body) and length(body) between 1 and 500 and body !~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]'),
  constraint sugar_notes_drawing_check check (private.is_canonical_svg(drawing_svg)),
  constraint sugar_notes_alt_needs_drawing check (drawing_alt is null or drawing_svg is not null),
  constraint sugar_notes_report_check check ((status = 'reported') = (status_before_report is not null) and status_before_report is distinct from 'reported'),
  constraint sugar_notes_private_check check (visibility = 'public' or status <> 'pending')
);
comment on column public.sugar_notes.body is 'The note''s text (the spec''s `text`): plain text, 1–500 characters, trimmed.';

create index sugar_notes_recipient_idx on public.sugar_notes(recipient_member_id, created_at desc) where recipient_member_id is not null;
create index sugar_notes_team_idx on public.sugar_notes(recipient_team, created_at desc) where recipient_team is not null;
create index sugar_notes_author_idx on public.sugar_notes(author_member_id, created_at desc);
create index sugar_notes_event_idx on public.sugar_notes(event_id);
create index sugar_notes_public_idx on public.sugar_notes(created_at desc) where visibility = 'public' and status = 'visible';
create index sugar_notes_batch_idx on public.sugar_notes(batch_id) where batch_id is not null;
create trigger sugar_notes_updated_at before update on public.sugar_notes for each row execute function public.set_updated_at();

create table public.sugar_reactions (
  note_id    uuid not null references public.sugar_notes(id) on delete cascade,
  member_id  uuid not null references public.profiles(id) on delete cascade,
  kind       public.sugar_reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (note_id, member_id, kind)
);

create table public.sugar_reports (
  id                 uuid primary key default gen_random_uuid(),
  note_id            uuid not null references public.sugar_notes(id) on delete cascade,
  reporter_member_id uuid references public.profiles(id) on delete set null,
  reason             text not null default '' constraint sugar_reports_reason_check check (length(reason) <= 300),
  created_at         timestamptz not null default now(),
  resolved_by        uuid references public.profiles(id) on delete set null,
  resolved_at        timestamptz,
  resolution         text constraint sugar_reports_resolution_check check (resolution in ('kept', 'removed')),
  constraint sugar_reports_resolved_check check ((resolved_at is null) = (resolution is null))
);
create index sugar_reports_note_idx on public.sugar_reports(note_id);
create unique index sugar_reports_one_open_idx on public.sugar_reports(note_id, reporter_member_id) where resolved_at is null;

-- When a member last opened a board ('me' = their own, or a team's role name): unread counts.
create table public.sugar_seen (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  board      text not null constraint sugar_seen_board_check check (board in ('me', 'executive', 'events', 'comms', 'finance', 'hr', 'admin', 'vice_president')),
  seen_at    timestamptz not null default now(),
  primary key (profile_id, board)
);

alter table public.sugar_notes enable row level security;
alter table public.sugar_reactions enable row level security;
alter table public.sugar_reports enable row level security;
alter table public.sugar_seen enable row level security;
-- No policies: reads and writes go through the functions below only.
revoke all on public.sugar_notes, public.sugar_reactions, public.sugar_reports, public.sugar_seen from anon, authenticated;

-- ── Who may do what ─────────────────────────────────────────────────────────
-- The signed-in member is the note's recipient (or in its team).
create or replace function private.sugar_is_recipient(n public.sugar_notes)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member() and (
    n.recipient_member_id = auth.uid()
    or (n.recipient_team is not null and private.in_team(auth.uid(), n.recipient_team))
  );
$$;

-- Board/HR: the admin queue (the only place anonymous authors are revealed).
create or replace function private.sugar_is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('executive') or public.has_role('hr');
$$;

-- Who approves a pending note: the recipient (member notes), any active OC
-- of the note's event (participant notes), and Board/HR for participant notes.
create or replace function private.sugar_can_approve(n public.sugar_notes)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select n.status = 'pending' and case n.source
    when 'member' then private.sugar_is_recipient(n)
    else (n.event_id is not null and public.is_event_oc(n.event_id)) or private.sugar_is_moderator()
  end;
$$;

-- Whether the signed-in member may read the note at all (boards, reports).
create or replace function private.sugar_can_read(n public.sugar_notes)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member() and (
    (n.status = 'visible' and (n.visibility = 'public' or private.sugar_is_recipient(n)))
    or private.sugar_can_approve(n)
  );
$$;

revoke all on function private.sugar_is_recipient(public.sugar_notes) from public, anon, authenticated;
revoke all on function private.sugar_is_moderator() from public, anon, authenticated;
revoke all on function private.sugar_can_approve(public.sugar_notes) from public, anon, authenticated;
revoke all on function private.sugar_can_read(public.sugar_notes) from public, anon, authenticated;

-- ── What a member sees of a note ────────────────────────────────────────────
-- One shape for boards, the homepage and the pending strip. Author fields
-- are null for anonymous notes (also for their author – is_mine tells the
-- author it is theirs); participant notes carry the name they typed.
create or replace function private.sugar_view(n public.sugar_notes)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', n.id,
    'created_at', n.created_at,
    'source', n.source,
    'visibility', n.visibility,
    'status', n.status,
    'is_anonymous', n.is_anonymous,
    'author_id', case when n.is_anonymous or n.source <> 'member' then null else n.author_member_id end,
    'author_name', case
      when n.is_anonymous then null
      when n.source = 'participant' then n.author_display_name
      else (select coalesce(nullif(a.full_name, ''), split_part(a.email, '@', 1)) from public.profiles a where a.id = n.author_member_id)
    end,
    'author_label', case
      when n.is_anonymous then 'Anonymous'
      when n.source = 'participant' then coalesce(n.author_display_name, 'A participant')
      when n.author_member_id is null then 'A former member'
      else (select private.first_name(a.full_name, a.email) from public.profiles a where a.id = n.author_member_id)
    end,
    'is_mine', n.source = 'member' and n.author_member_id = auth.uid(),
    'recipient_id', n.recipient_member_id,
    'recipient_team', n.recipient_team,
    'recipient_name', case
      when n.recipient_team is not null then public.sugar_team_label(n.recipient_team)
      else (select coalesce(nullif(r.full_name, ''), split_part(r.email, '@', 1)) from public.profiles r where r.id = n.recipient_member_id)
    end,
    'event_id', n.event_id,
    'event_title', (select e.title from public.events e where e.id = n.event_id),
    'body', n.body,
    'drawing_svg', n.drawing_svg,
    'drawing_alt', n.drawing_alt,
    'reactions', case when n.visibility = 'public' and n.status = 'visible' then (
      select jsonb_build_object(
        'heart', count(*) filter (where x.kind = 'heart'),
        'clap', count(*) filter (where x.kind = 'clap'),
        'laugh', count(*) filter (where x.kind = 'laugh'),
        'sparkle', count(*) filter (where x.kind = 'sparkle'))
      from public.sugar_reactions x where x.note_id = n.id
    ) end,
    'my_reactions', coalesce((select jsonb_agg(x.kind order by x.kind) from public.sugar_reactions x where x.note_id = n.id and x.member_id = auth.uid()), '[]'::jsonb),
    'can_react', n.visibility = 'public' and n.status = 'visible' and not (n.source = 'member' and n.author_member_id is not distinct from auth.uid()),
    'can_hide', n.status = 'visible' and private.sugar_is_recipient(n),
    'can_approve', private.sugar_can_approve(n),
    'can_delete', n.source = 'member' and n.author_member_id = auth.uid() and n.created_at > now() - interval '24 hours'
  );
$$;
revoke all on function private.sugar_view(public.sugar_notes) from public, anon, authenticated;

-- ── Reads ───────────────────────────────────────────────────────────────────
-- A board page, newest first: board_kind 'member' (board_id = profile id) or
-- 'team' (board_id = role name); tab 'public' (public, visible notes) or
-- 'private' (only for the recipient / the team's members). Keyset paging
-- with the last row's created_at and id.
create or replace function public.sugar_board(
  board_kind text,
  board_id text,
  tab text default 'public',
  before_at timestamptz default null,
  before_id uuid default null,
  max_rows integer default 20
)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  member uuid;
  team public.app_role;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if tab not in ('public', 'private') or board_kind not in ('member', 'team') then
    raise exception 'Unknown board' using errcode = '22023';
  end if;
  if board_kind = 'member' then
    if board_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Unknown board' using errcode = '22023';
    end if;
    member := board_id::uuid;
    if tab = 'private' and member <> auth.uid() then
      raise exception 'Private notes are only for their recipient' using errcode = '42501';
    end if;
  else
    if public.sugar_team_label(board_id::public.app_role) is null then
      raise exception 'Unknown board' using errcode = '22023';
    end if;
    team := board_id::public.app_role;
    if tab = 'private' and not private.in_team(auth.uid(), team) then
      raise exception 'Private notes are only for the team' using errcode = '42501';
    end if;
  end if;
  return query
  select private.sugar_view(n)
  from public.sugar_notes n
  where (n.recipient_member_id = member or n.recipient_team = team)
    and n.status = 'visible'
    and n.visibility = tab::public.sugar_visibility
    and (before_at is null or (n.created_at, n.id) < (before_at, coalesce(before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
  order by n.created_at desc, n.id desc
  limit least(greatest(coalesce(max_rows, 20), 1), 50);
exception
  when invalid_text_representation then
    raise exception 'Unknown board' using errcode = '22023';
end;
$$;

-- The newest public, visible notes across the organisation (homepage card).
create or replace function public.sugar_latest(max_rows integer default 3)
returns setof jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.sugar_view(n)
  from public.sugar_notes n
  where public.is_workspace_member() and n.visibility = 'public' and n.status = 'visible'
  order by n.created_at desc, n.id desc
  limit least(greatest(coalesce(max_rows, 3), 1), 12);
$$;

-- Pending notes the signed-in member can approve: anonymous public notes to
-- them or their teams ("Waiting for your OK"), participant notes of events
-- they are OC of (Board/HR see those in the admin queue). Batches once.
create or replace function public.sugar_pending_for_me()
returns setof jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select v from (
    select distinct on (coalesce(n.batch_id, n.id)) n.created_at, n.id, private.sugar_view(n) as v
    from public.sugar_notes n
    where public.is_workspace_member() and n.status = 'pending'
      and (
        (n.source = 'member' and private.sugar_is_recipient(n))
        or (n.source = 'participant' and n.event_id is not null and public.is_event_oc(n.event_id))
      )
    order by coalesce(n.batch_id, n.id), coalesce(n.recipient_member_id = auth.uid(), false) desc, n.created_at
  ) s
  order by s.created_at desc, s.id desc;
$$;

-- Unread counts: visible notes to the member and their teams since they last
-- opened each board (not their own notes), and notes waiting for their OK.
create or replace function public.sugar_unread_count()
returns table (unread integer, pending integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.sugar_notes n
     where n.status = 'visible'
       and n.author_member_id is distinct from auth.uid()
       and (
         (n.recipient_member_id = auth.uid()
          and n.created_at > coalesce((select s.seen_at from public.sugar_seen s where s.profile_id = auth.uid() and s.board = 'me'), '-infinity'))
         or (n.recipient_team is not null and private.in_team(auth.uid(), n.recipient_team)
          and n.created_at > coalesce((select s.seen_at from public.sugar_seen s where s.profile_id = auth.uid() and s.board = n.recipient_team::text), '-infinity'))
       )),
    (select count(*)::integer from public.sugar_pending_for_me())
  where public.is_workspace_member();
$$;

-- Marks a board as read ('me' or a team the member belongs to).
create or replace function public.sugar_mark_seen(board_name text default 'me')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if board_name <> 'me' and (public.sugar_team_label(board_name::public.app_role) is null or not private.in_team(auth.uid(), board_name::public.app_role)) then
    raise exception 'Not your board' using errcode = '42501';
  end if;
  insert into public.sugar_seen (profile_id, board, seen_at) values (auth.uid(), board_name, now())
  on conflict (profile_id, board) do update set seen_at = excluded.seen_at;
exception
  when invalid_text_representation then
    raise exception 'Not your board' using errcode = '42501';
end;
$$;

-- Who reacted to a public, visible note (tooltip / long-press list).
create or replace function public.sugar_note_reactors(note uuid)
returns table (kind public.sugar_reaction_kind, member_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select x.kind, x.member_id, coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1))
  from public.sugar_notes n
  join public.sugar_reactions x on x.note_id = n.id
  join public.profiles p on p.id = x.member_id
  where n.id = note and public.is_workspace_member() and n.visibility = 'public' and n.status = 'visible'
  order by x.kind, x.created_at;
$$;

-- Teams a member can address, and which the signed-in member is on.
create or replace function public.sugar_teams()
returns table (team public.app_role, label text, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.team, public.sugar_team_label(t.team), private.in_team(auth.uid(), t.team)
  from unnest(array['executive', 'events', 'comms', 'finance', 'hr', 'admin', 'vice_president']::public.app_role[]) with ordinality as t (team, ord)
  where public.is_workspace_member()
  order by t.ord;
$$;

-- Board/HR: reported notes (open reports) and participant notes waiting for
-- approval. The only response with the author of anonymous notes.
create or replace function public.sugar_admin_queue()
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.sugar_is_moderator() then
    raise exception 'Only Board and HR see the queue' using errcode = '42501';
  end if;
  return query
  select q.v from (
    select n.created_at, private.sugar_view(n) || jsonb_build_object(
      'queue', 'report',
      'revealed_author_id', n.author_member_id,
      'revealed_author_name', case when n.source = 'participant' then n.author_display_name
        else (select coalesce(nullif(a.full_name, ''), split_part(a.email, '@', 1)) from public.profiles a where a.id = n.author_member_id) end,
      'status_before_report', n.status_before_report,
      'reports', (select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'created_at', r.created_at,
                    'reporter_name', (select coalesce(nullif(p.full_name, ''), split_part(p.email, '@', 1)) from public.profiles p where p.id = r.reporter_member_id))
                  order by r.created_at)
                  from public.sugar_reports r where r.note_id = n.id and r.resolved_at is null)
    ) as v
    from public.sugar_notes n
    where n.status = 'reported'
    union all
    select s.created_at, s.v from (
      select distinct on (coalesce(n.batch_id, n.id)) n.created_at, private.sugar_view(n) || jsonb_build_object(
        'queue', 'participant_pending',
        'batch_size', (select count(*) from public.sugar_notes b where b.batch_id = n.batch_id)
      ) as v
      from public.sugar_notes n
      where n.status = 'pending' and n.source = 'participant'
      order by coalesce(n.batch_id, n.id), n.created_at
    ) s
  ) q
  order by q.created_at desc;
end;
$$;

-- ── Writes ──────────────────────────────────────────────────────────────────
-- Sends a note. Errors (SQLSTATE): 42501 not a member; 22023 invalid input
-- (message says what); MS429 rate limit (10 per author per 24 h); MS430
-- rate limit (3 per author → recipient per 24 h).
create or replace function public.send_sugar(
  message text,
  recipient_member uuid default null,
  recipient_team public.app_role default null,
  is_public boolean default true,
  anonymous boolean default false,
  event uuid default null,
  drawing text default null,
  drawing_alt text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean text := btrim(coalesce(message, ''));
  alt text := nullif(btrim(coalesce(drawing_alt, '')), '');
  svg text := nullif(btrim(coalesce(drawing, '')), '');
  note uuid;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if num_nonnulls(recipient_member, recipient_team) <> 1 then
    raise exception 'Choose one person or team' using errcode = '22023';
  end if;
  if recipient_member = me then
    raise exception 'You cannot send sugar to yourself' using errcode = '22023';
  end if;
  if recipient_member is not null and not exists (select 1 from public.profiles p where p.id = recipient_member) then
    raise exception 'Unknown member' using errcode = '22023';
  end if;
  if recipient_team is not null and public.sugar_team_label(recipient_team) is null then
    raise exception 'This team has no board' using errcode = '22023';
  end if;
  if length(clean) = 0 then
    raise exception 'Write a few words' using errcode = '22023';
  end if;
  if length(clean) > 500 then
    raise exception 'Keep it to 500 characters' using errcode = '22023';
  end if;
  if svg is not null and not private.is_canonical_svg(svg) then
    raise exception 'The drawing could not be read' using errcode = '22023';
  end if;
  if alt is not null and (svg is null or length(alt) > 120) then
    raise exception 'The drawing''s description is up to 120 characters' using errcode = '22023';
  end if;
  if event is not null and not public.can_read_event(event) then
    raise exception 'Unknown event' using errcode = '22023';
  end if;
  if (select count(*) from public.sugar_notes n where n.author_member_id = me and n.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'That is a lot of sugar for one day – try again tomorrow' using errcode = 'MS429';
  end if;
  if (select count(*) from public.sugar_notes n
      where n.author_member_id = me and n.created_at > now() - interval '24 hours'
        and (n.recipient_member_id = recipient_member or n.recipient_team = send_sugar.recipient_team)) >= 3 then
    raise exception 'You have already sent them 3 notes today – save some for tomorrow' using errcode = 'MS430';
  end if;

  insert into public.sugar_notes (author_member_id, is_anonymous, recipient_member_id, recipient_team, visibility, status,
                                  body, drawing_svg, drawing_alt, event_id, source, semester)
  values (me, coalesce(anonymous, false), recipient_member, send_sugar.recipient_team,
          case when coalesce(is_public, true) then 'public' else 'private' end::public.sugar_visibility,
          case when coalesce(is_public, true) and coalesce(anonymous, false) then 'pending' else 'visible' end::public.sugar_status,
          clean, svg, alt, event, 'member', public.semester_of(now()))
  returning id into note;
  return note;
end;
$$;

-- The recipient (or a team member) hides a visible note from the board.
create or replace function public.sugar_hide(note uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.sugar_notes;
begin
  select * into n from public.sugar_notes where id = note for update;
  if not found or not private.sugar_is_recipient(n) then
    raise exception 'Only the recipient can hide this note' using errcode = '42501';
  end if;
  if n.status <> 'visible' then
    raise exception 'This note is not on the board' using errcode = '22023';
  end if;
  update public.sugar_notes set status = 'hidden' where id = note;
end;
$$;

-- Approve / decline a pending note (the whole batch of a participant note).
create or replace function private.sugar_decide(note uuid, next_status public.sugar_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.sugar_notes;
begin
  select * into n from public.sugar_notes where id = note for update;
  if not found or not public.is_workspace_member() then
    raise exception 'No such note' using errcode = '42501';
  end if;
  if n.status <> 'pending' then
    raise exception 'This note is not waiting for approval' using errcode = '22023';
  end if;
  if not private.sugar_can_approve(n) then
    raise exception 'Only the recipient or the event''s OC can decide' using errcode = '42501';
  end if;
  update public.sugar_notes set status = next_status
  where status = 'pending' and (id = note or (n.batch_id is not null and batch_id = n.batch_id));
end;
$$;
revoke all on function private.sugar_decide(uuid, public.sugar_status) from public, anon, authenticated;

create or replace function public.sugar_approve(note uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.sugar_decide(note, 'visible');
$$;

create or replace function public.sugar_decline(note uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.sugar_decide(note, 'hidden');
$$;

-- The author deletes their own note within 24 hours (gone for good).
create or replace function public.sugar_delete_own(note uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  delete from public.sugar_notes n
  where n.id = note and n.source = 'member' and n.author_member_id = auth.uid() and n.created_at > now() - interval '24 hours';
  if not found then
    raise exception 'You can delete your own notes for 24 hours after sending' using errcode = '42501';
  end if;
end;
$$;

-- Toggles a reaction; returns whether it is now on.
create or replace function public.sugar_react_toggle(note uuid, kind public.sugar_reaction_kind)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.sugar_notes;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  select * into n from public.sugar_notes where id = note;
  if not found or n.visibility <> 'public' or n.status <> 'visible' then
    raise exception 'Reactions are only for public notes on a board' using errcode = '22023';
  end if;
  if n.source = 'member' and n.author_member_id = auth.uid() then
    raise exception 'You cannot react to your own note' using errcode = '22023';
  end if;
  delete from public.sugar_reactions r where r.note_id = note and r.member_id = auth.uid() and r.kind = sugar_react_toggle.kind;
  if found then
    return false;
  end if;
  insert into public.sugar_reactions (note_id, member_id, kind) values (note, auth.uid(), sugar_react_toggle.kind);
  return true;
end;
$$;

-- Any member who can see a note reports it: it leaves the board until
-- Board/HR decide.
create or replace function public.sugar_report(note uuid, reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.sugar_notes;
  why text := left(btrim(coalesce(reason, '')), 300);
begin
  select * into n from public.sugar_notes where id = note for update;
  if not found or not (private.sugar_can_read(n) or n.status = 'reported' and private.sugar_is_recipient(n)) then
    raise exception 'No such note' using errcode = '42501';
  end if;
  insert into public.sugar_reports (note_id, reporter_member_id, reason) values (note, auth.uid(), why)
  on conflict (note_id, reporter_member_id) where resolved_at is null do update set reason = excluded.reason;
  if n.status <> 'reported' then
    update public.sugar_notes set status_before_report = status, status = 'reported' where id = note;
  end if;
end;
$$;

-- Board/HR: keep (back to the status before the report) or remove.
create or replace function public.sugar_resolve_report(note uuid, decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.sugar_notes;
begin
  if not private.sugar_is_moderator() then
    raise exception 'Only Board and HR resolve reports' using errcode = '42501';
  end if;
  if decision not in ('keep', 'remove') then
    raise exception 'Keep or remove' using errcode = '22023';
  end if;
  select * into n from public.sugar_notes where id = note for update;
  if not found or n.status <> 'reported' then
    raise exception 'This note has no open report' using errcode = '22023';
  end if;
  update public.sugar_reports set resolved_at = now(), resolved_by = auth.uid(),
    resolution = case when decision = 'keep' then 'kept' else 'removed' end
  where note_id = note and resolved_at is null;
  update public.sugar_notes
  set status = case when decision = 'keep' then n.status_before_report else 'removed' end,
      status_before_report = null
  where id = note;
end;
$$;

-- ── Grants ──────────────────────────────────────────────────────────────────
do $$
declare
  f text;
begin
  foreach f in array array[
    'sugar_board(text, text, text, timestamptz, uuid, integer)', 'sugar_latest(integer)', 'sugar_pending_for_me()',
    'sugar_unread_count()', 'sugar_mark_seen(text)', 'sugar_note_reactors(uuid)', 'sugar_teams()', 'sugar_admin_queue()',
    'send_sugar(text, uuid, public.app_role, boolean, boolean, uuid, text, text)', 'sugar_hide(uuid)', 'sugar_approve(uuid)',
    'sugar_decline(uuid)', 'sugar_delete_own(uuid)', 'sugar_react_toggle(uuid, public.sugar_reaction_kind)',
    'sugar_report(uuid, text)', 'sugar_resolve_report(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
