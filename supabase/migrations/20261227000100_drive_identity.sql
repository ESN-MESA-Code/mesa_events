-- ============================================================
-- MESA Events Platform – event folders keep their identity (2026-12-27)
--
-- Until now a workspace or photo folder was found by its name: a renamed or
-- moved event got a new folder and the team's files stayed in the old one,
-- two events with the same name and date shared one, two jobs at once could
-- make two. Now:
--
-- * event + kind (workspace, photos) is the key, the folder's id belongs to
--   one event only (unique), and the app stamps in Drive what it makes;
-- * drive_claims – one job at a time per folder (and per semester folder);
-- * reserved_id – the id a new folder will have, stored before it is made, so
--   a lost answer never makes a second one (drive_reserve(); not for events
--   that do not run);
-- * drive_problem – why the app stopped (in the bin, moved away, somebody
--   else's …), shown on the event; resolve_event_folder() is the way on;
-- * two events that share a folder today are both held until the Events team
--   decides – nothing says whose it is;
-- * drive_old_exports – the Docs of before, listed only: a Doc was found by its
--   name until now, so its stored id does not prove that the app made it;
-- * the workspace jobs have new names, which the previous version cannot run:
--   a worker still on it writes no old Doc after this migration;
-- * cancelling an event, and changes to its details, refresh the info Doc;
-- * while a photo folder is held (drive_problem) its address is not in what
--   people read, nor is that of a folder in dispute (folder_candidate()); drive_repairs() lists what the Events team
--   puts right; every album is looked at once after the release, members' albums every week (album_checks()).
--
-- Only adds. The fake Drive's two unique names (local, staging) stay for now: the previous version upserts on
-- them. They go in a later release.
-- ============================================================

-- ── Only while no job runs (production) ─────────────────────────────────────
-- A job the previous version still works on would go on by name, next to the new version (docs/DEPLOY.md,
-- "Releases that change the Drive jobs"). Anything that does not say it is staging or a local database counts as
-- production. There somebody must have paused the jobs, which leaves a mark; no address at all is not one.
do $$
declare
  jobs_url constant boolean := exists (select 1 from private.config where key = 'job_runner_url');
  paused   constant boolean := exists (select 1 from private.config where key = 'job_runner_url_paused');
begin
  if exists (select 1 from private.config where key = 'environment' and value in ('staging', 'development')) then
    return;
  end if;
  if exists (select 1 from public.jobs where status = 'running') then
    raise exception 'A job is still running. Let it finish before this release: docs/DEPLOY.md, "Releases that change the Drive jobs"';
  end if;
  -- A database made from empty (the local seed says "development" only after the migrations) has nothing to pause.
  if not jobs_url and not paused
     and not exists (select 1 from public.events) and not exists (select 1 from public.profiles) and not exists (select 1 from public.jobs) then
    return;
  end if;
  if jobs_url or not paused then
    raise exception 'Pause the jobs before this release: docs/DEPLOY.md, "Releases that change the Drive jobs"';
  end if;
end;
$$;

alter table public.event_workspaces
  add column parent_id          text,
  add column reserved_id        text,
  add column replaced_ids       text[] not null default '{}',
  add column allow_namesake     boolean not null default false,
  add column drive_problem      text constraint event_workspaces_problem_check
    check (drive_problem in ('missing', 'trashed', 'moved_out', 'no_access', 'conflict', 'ambiguous', 'namesake', 'access', 'shared')),
  add column candidate_id       text,
  add column candidate_url      text,
  add column photos_shortcut_id text,
  add column photos_error       text constraint event_workspaces_photos_error_check check (length(photos_error) <= 500),
  -- {"info": "<time>"} – a Doc or shortcut being made whose id is not known yet: looked for before it is made again.
  add column pending_files      jsonb not null default '{}' constraint event_workspaces_pending_check check (jsonb_typeof(pending_files) = 'object'),
  -- Files the last copy left out (fewer people may open the original), and earlier copies that are not where they were.
  add column copy_left_out      int not null default 0,
  add column copy_unclear       int not null default 0,
  -- The photo folder the workspace links to; another one now means: export again.
  add column photos_folder_id   text,
  -- {"info": "missing"} – what is wrong with one of the app's own files (lib/driveProblems.ts FILE_PROBLEMS).
  add column file_problems      jsonb not null default '{}' constraint event_workspaces_file_problems_check check (jsonb_typeof(file_problems) = 'object');

alter table public.event_photo_folders
  add column parent_id      text,
  add column reserved_id    text,
  add column replaced_ids   text[] not null default '{}',
  add column allow_namesake boolean not null default false,
  add column drive_problem  text constraint event_photo_folders_problem_check
    check (drive_problem in ('missing', 'trashed', 'moved_out', 'no_access', 'conflict', 'ambiguous', 'namesake', 'access', 'guests')),
  add column candidate_id   text,
  add column candidate_url  text,
  -- When the app last asked Drive about the folder and got an answer, and when the weekly look was last asked for.
  add column checked_at     timestamptz,
  add column check_asked_at timestamptz;

-- ── The exports of before: a list, nothing else ─────────────────────────────
-- No foreign key: the list outlives the event. (docs/DEPLOY.md, "Old exports in Drive")
create table public.drive_old_exports (
  file_id     text not null,
  event_id    uuid not null,
  kind        text not null check (kind in ('description', 'info', 'photos_link')),
  folder_id   text,
  folder_path text,
  found_at    timestamptz not null default now(),
  -- Set by hand once somebody has dealt with the file in Drive (docs/DEPLOY.md).
  settled_at  timestamptz,
  primary key (file_id, event_id)
);
alter table public.drive_old_exports enable row level security;
revoke all on public.drive_old_exports from anon, authenticated;
grant select, insert, update, delete on public.drive_old_exports to service_role;

insert into public.drive_old_exports (file_id, event_id, kind, folder_id, folder_path)
select x.file_id, w.event_id, x.kind, w.folder_id, w.folder_path
from public.event_workspaces w
cross join lateral (
  select w.description_doc_id as file_id, 'description' as kind
  union all select w.info_doc_id, 'info'
  union all select f ->> 'id', 'photos_link' from jsonb_array_elements(w.files) f
    where f ->> 'app' = 'true' and f ->> 'mime_type' = 'application/vnd.google-apps.shortcut'
) x
where x.file_id is not null
on conflict do nothing;
-- From here on a stored id is one the app made and stamped itself.
update public.event_workspaces set description_doc_id = null, info_doc_id = null where description_doc_id is not null or info_doc_id is not null;

-- Events that share a folder (same name and date): nobody keeps it by itself. The folder is the candidate of
-- each; the Events team says whose it is (resolve_event_folder()), the others get a new one.
update public.event_workspaces w
set candidate_id = w.folder_id, candidate_url = w.folder_url, folder_id = null, folder_url = null, files = '[]', drive_problem = 'conflict'
where w.folder_id in (select folder_id from public.event_workspaces where folder_id is not null group by folder_id having count(*) > 1);
update public.event_photo_folders f
set candidate_id = f.folder_id, candidate_url = f.folder_url, folder_id = null, folder_url = null, drive_problem = 'conflict'
where f.folder_id in (select folder_id from public.event_photo_folders where folder_id is not null group by folder_id having count(*) > 1);
-- Errors of the version before may name any of these folders, in any event. The next job says it again if it is so.
update public.event_workspaces set sync_error = null where sync_error is not null;
update public.event_photo_folders set count_error = null where count_error is not null;

create unique index event_workspaces_folder_idx on public.event_workspaces(folder_id) where folder_id is not null;
create unique index event_photo_folders_folder_idx on public.event_photo_folders(folder_id) where folder_id is not null;

-- ── Semester folders ────────────────────────────────────────────────────────
create table public.drive_containers (
  root_id     text not null,
  -- "Public Events/2026 WiSe", below the root.
  path        text not null,
  folder_id   text,
  reserved_id text,
  created_at  timestamptz not null default now(),
  primary key (root_id, path)
);

-- ── One writer ──────────────────────────────────────────────────────────────
create table public.drive_claims (
  claim_key  text primary key,
  token      uuid not null,
  holder     text,
  expires_at timestamptz not null
);

-- ── Copies from an earlier run ──────────────────────────────────────────────
-- By the original's id; names can be the same twice. target_id null: being copied, the answer is not known yet.
create table public.drive_copies (
  event_id   uuid not null references public.events(id) on delete cascade,
  source_id  text not null,
  -- The workspace it was made for: in a new one everything is copied anew.
  folder_id  text not null,
  target_id  text,
  started_at timestamptz not null default now(),
  primary key (event_id, source_id)
);
alter table public.drive_copies enable row level security;
revoke all on public.drive_copies from anon, authenticated;
grant select, insert, update, delete on public.drive_copies to service_role;

alter table public.drive_containers enable row level security;
alter table public.drive_claims enable row level security;
revoke all on public.drive_containers, public.drive_claims from anon, authenticated;
grant select, insert, update, delete on public.drive_containers, public.drive_claims to service_role;

-- The claim's token, or null while another job holds it. A job that died loses it after five minutes.
create function public.drive_claim(claim text, worker text default null)
returns uuid
language sql
security definer
set search_path = ''
as $$
  insert into public.drive_claims as c (claim_key, token, holder, expires_at)
  values (claim, gen_random_uuid(), worker, now() + interval '5 minutes')
  on conflict (claim_key) do update set token = excluded.token, holder = excluded.holder, expires_at = excluded.expires_at
    where c.expires_at < now()
  returning token;
$$;

-- Still ours? Then five more minutes.
create function public.drive_renew(claim text, held uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with u as (update public.drive_claims set expires_at = now() + interval '5 minutes' where claim_key = claim and token = held returning 1)
  select exists (select 1 from u);
$$;

create function public.drive_release(claim text, held uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.drive_claims where claim_key = claim and token = held;
$$;

-- The id the event's new folder gets: stored first, the same one on every retry.
-- Null when the event does not run (a job from before a cancellation) or is imported history.
create function public.drive_reserve(event uuid, folder_kind text, claim text, held uuid, new_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  id text;
begin
  if not exists (select 1 from public.drive_claims c where c.claim_key = claim and c.token = held) then
    raise exception 'The claim on this folder was lost' using errcode = '55006';
  end if;
  perform 1 from public.events e
  where e.id = event and e.source = 'platform' and e.status in ('confirmed', 'understaffed', 'completed')
  for share;
  if not found then
    return null;
  end if;
  if folder_kind = 'workspace' then
    insert into public.event_workspaces as w (event_id, reserved_id) values (event, new_id)
    on conflict (event_id) do update set reserved_id = coalesce(w.reserved_id, excluded.reserved_id)
    returning reserved_id into id;
  elsif folder_kind = 'photos' then
    insert into public.event_photo_folders as f (event_id, reserved_id) values (event, new_id)
    on conflict (event_id) do update set reserved_id = coalesce(f.reserved_id, excluded.reserved_id)
    returning reserved_id into id;
  else
    raise exception 'Unknown folder kind' using errcode = '22023';
  end if;
  return id;
end;
$$;

revoke all on function public.drive_claim(text, text), public.drive_renew(text, uuid), public.drive_release(text, uuid),
  public.drive_reserve(uuid, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.drive_claim(text, text), public.drive_renew(text, uuid), public.drive_release(text, uuid),
  public.drive_reserve(uuid, text, text, uuid, text) to service_role;

-- ── The way on when the app stopped ─────────────────────────────────────────
-- 'new': a new folder (the old one stays where it is). 'use': the folder the app
-- found but did not take (same name, or shared with another event) – the Events
-- team's decision; the unique index lets only one event have it.
create function public.resolve_event_folder(event uuid, folder_kind text, choice text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  problem text;
  old_id text;
  candidate text;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.has_role('events') or (choice = 'new' and public.is_event_staff(event))) then
    raise exception 'Only the Events team (a new folder: also the event''s OC and helpers) decides this' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') then
    raise exception 'Folders are made for running events' using errcode = '22023';
  end if;
  if folder_kind = 'workspace' then
    select drive_problem, folder_id, candidate_id into problem, old_id, candidate from public.event_workspaces where event_id = event for update;
  elsif folder_kind = 'photos' then
    select drive_problem, folder_id, candidate_id into problem, old_id, candidate from public.event_photo_folders where event_id = event for update;
  else
    raise exception 'Unknown folder kind' using errcode = '22023';
  end if;

  if choice = 'use' then
    if problem is null or problem not in ('namesake', 'conflict') or candidate is null then
      raise exception 'There is no folder to take over' using errcode = '22023';
    end if;
    -- The previous version may have bound a held folder again before it was replaced: still nobody's.
    if folder_kind = 'workspace' then
      update public.event_workspaces w set folder_id = null, folder_url = null where w.folder_id = candidate and w.event_id <> event and w.drive_problem = 'conflict' and w.candidate_id = candidate;
      update public.event_workspaces set folder_id = candidate_id, folder_url = candidate_url, folder_path = null, parent_id = null, reserved_id = null,
        candidate_id = null, candidate_url = null, drive_problem = null, description_doc_id = null, info_doc_id = null, photos_shortcut_id = null, pending_files = '{}', file_problems = '{}'
      where event_id = event;
    else
      update public.event_photo_folders f set folder_id = null, folder_url = null where f.folder_id = candidate and f.event_id <> event and f.drive_problem = 'conflict' and f.candidate_id = candidate;
      update public.event_photo_folders set folder_id = candidate_id, folder_url = candidate_url, folder_path = null, parent_id = null, reserved_id = null,
        candidate_id = null, candidate_url = null, drive_problem = null where event_id = event;
    end if;
  elsif choice = 'new' then
    if problem is null or problem not in ('missing', 'trashed', 'moved_out', 'conflict', 'ambiguous', 'namesake') then
      raise exception 'There is nothing to make again' using errcode = '22023';
    end if;
    if folder_kind = 'workspace' then
      update public.event_workspaces set replaced_ids = array_remove(replaced_ids || old_id || reserved_id || candidate, null), folder_id = null, folder_url = null, folder_path = null,
        parent_id = null, reserved_id = null, allow_namesake = true, candidate_id = null, candidate_url = null, drive_problem = null,
        description_doc_id = null, info_doc_id = null, photos_shortcut_id = null, pending_files = '{}', file_problems = '{}', files = '[]' where event_id = event;
    else
      update public.event_photo_folders set replaced_ids = array_remove(replaced_ids || old_id || reserved_id || candidate, null), folder_id = null, folder_url = null, folder_path = null,
        parent_id = null, reserved_id = null, allow_namesake = true, candidate_id = null, candidate_url = null, drive_problem = null,
        photo_count = null, counted_at = null, count_error = null where event_id = event;
    end if;
  else
    raise exception 'Unknown choice' using errcode = '22023';
  end if;

  perform private.log(case folder_kind when 'workspace' then 'event_workspaces' else 'event_photo_folders' end, event::text, 'update', event, e.cycle_id,
                      jsonb_build_object('folder', choice, 'was', problem));
  if folder_kind = 'photos' then
    perform private.enqueue_job('drive.ensure_folder', jsonb_build_object('event_id', event), 'drive.ensure_folder:' || event, event, true);
  else
    perform private.enqueue_workspace_sync(event, '0');
  end if;
exception when unique_violation then
  raise exception 'That folder belongs to another event' using errcode = '22023';
end;
$$;
revoke all on function public.resolve_event_folder(uuid, text, text) from public, anon;
grant execute on function public.resolve_event_folder(uuid, text, text) to authenticated;

-- One of the app's own files cannot be found, and somebody has looked: the app may make it again.
create function public.resolve_event_file(event uuid, file_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.events;
  problem text;
begin
  select * into e from public.events where id = event;
  if not found or not public.can_read_event(event) then
    raise exception 'No such event' using errcode = '22023';
  end if;
  if not (public.has_role('events') or public.is_event_staff(event)) then
    raise exception 'Only the event''s OC and helpers (or the Events team) do this' using errcode = '42501';
  end if;
  if e.status not in ('confirmed', 'understaffed', 'completed') then
    raise exception 'The workspace is made for running events' using errcode = '22023';
  end if;
  select w.file_problems ->> file_kind into problem from public.event_workspaces w where w.event_id = event for update;
  if file_kind not in ('description', 'info', 'photos_link') or problem is null or problem not in ('missing', 'unknown') then
    raise exception 'There is nothing to make again' using errcode = '22023';
  end if;
  update public.event_workspaces set
    description_doc_id = case when file_kind = 'description' then null else description_doc_id end,
    info_doc_id = case when file_kind = 'info' then null else info_doc_id end,
    photos_shortcut_id = case when file_kind = 'photos_link' then null else photos_shortcut_id end,
    pending_files = pending_files - file_kind,
    file_problems = file_problems - file_kind
  where event_id = event;
  perform private.log('event_workspaces', event::text, 'update', event, e.cycle_id, jsonb_build_object('file', file_kind, 'was', problem));
  perform private.enqueue_workspace_sync(event, '0');
end;
$$;
revoke all on function public.resolve_event_file(uuid, text) from public, anon;
grant execute on function public.resolve_event_file(uuid, text) to authenticated;

-- ── No way to a photo folder the app stopped at ─────────────────────────────
-- lib/driveProblems.ts folderUsable(), the other way round.
create function private.photos_held(problem text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select problem is not null and problem not in ('access', 'name_taken');
$$;
revoke all on function private.photos_held(text) from public, anon, authenticated;

-- A workspace's list without its ways to the photo folder: the app's shortcut, and one the team made.
create function private.without_photos(listed jsonb, photos_id text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(f order by n), '[]') from jsonb_array_elements(listed) with ordinality as x(f, n)
  where not (coalesce(f ->> 'mime_type', '') like '%.shortcut'
             and (coalesce(f ->> 'app', '') = 'true' or coalesce(f ->> 'url' = 'https://drive.google.com/drive/folders/' || photos_id, false)));
$$;
revoke all on function private.without_photos(jsonb, text) from public, anon, authenticated;

-- While the app stopped, the row holds no address (people read the row; the jobs go by folder_id, which only they
-- read). It is back as soon as the reason is gone.
create function private.photo_folder_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.photos_held(new.drive_problem) then
    new.folder_url := null;
  elsif tg_op = 'UPDATE' and private.photos_held(old.drive_problem) and new.folder_url is null and new.folder_id is not null then
    new.folder_url := 'https://drive.google.com/drive/folders/' || new.folder_id;
  end if;
  return new;
end;
$$;
revoke all on function private.photo_folder_address() from public, anon, authenticated;
create trigger photo_folder_address before insert or update on public.event_photo_folders
  for each row execute function private.photo_folder_address();

-- A workspace that is (also) another event's: its address and the links into it are not in the row while that is so,
-- whoever writes last. The address comes back with the reason gone, the list with the export after that.
create function private.workspace_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.drive_problem = 'conflict' then
    new.folder_url := null;
    new.files := '[]';
    new.sync_error := null;
    new.photos_error := null;
  elsif tg_op = 'UPDATE' and old.drive_problem = 'conflict' and new.folder_url is null and new.folder_id is not null then
    new.folder_url := 'https://drive.google.com/drive/folders/' || new.folder_id;
  end if;
  return new;
end;
$$;
revoke all on function private.workspace_address() from public, anon, authenticated;
create trigger workspace_address before insert or update on public.event_workspaces
  for each row execute function private.workspace_address();

-- When the reason to stop changes, the shortcut leaves the workspace's list at once, not only with the next
-- export, and the status message in Chat follows.
create function private.photo_problem_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.photos_held(new.drive_problem) then
    update public.event_workspaces w set files = private.without_photos(w.files, coalesce(new.folder_id, new.candidate_id)) where w.event_id = new.event_id;
  end if;
  perform private.enqueue_chat_status(new.event_id);
  return null;
end;
$$;
revoke all on function private.photo_problem_changed() from public, anon, authenticated;
create trigger photo_problem_changed after update on public.event_photo_folders
  for each row when (old.drive_problem is distinct from new.drive_problem) execute function private.photo_problem_changed();

-- The one way the jobs write the list. The photo folder's row is locked first, then the workspace's, as in the
-- trigger above: a job that looked at the photo folder a while ago cannot put its link back. Nor does the list of a
-- folder that is not the event's any more get in.
create function public.store_workspace_files(event uuid, folder text, listed jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  photos public.event_photo_folders;
  linked text;
begin
  -- A row to lock, also before there is a folder.
  insert into public.event_photo_folders (event_id) values (event) on conflict (event_id) do nothing;
  select * into photos from public.event_photo_folders f where f.event_id = event for share;
  update public.event_workspaces w
  set files = case when private.photos_held(photos.drive_problem) then private.without_photos(listed, coalesce(photos.folder_id, photos.candidate_id)) else listed end,
      synced_at = now()
  where w.event_id = event and w.folder_id = folder
  returning w.photos_folder_id into linked;
  -- The info Doc was written before the photo folder stopped: once more.
  if linked is not null and private.photos_held(photos.drive_problem) then
    perform private.enqueue_workspace_sync(event, '0');
  end if;
end;
$$;
revoke all on function public.store_workspace_files(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.store_workspace_files(uuid, text, jsonb) to service_role;

-- The albums two events shared until now (above, before there were triggers): no way to them in the lists either.
update public.event_workspaces w set files = private.without_photos(w.files, f.candidate_id)
from public.event_photo_folders f where f.event_id = w.event_id and private.photos_held(f.drive_problem);

-- What people may read of the two tables: the columns of before (but no ids of folders and Docs), and the new ones
-- that are shown. The other ids are the jobs'. A later column needs its own grant.
revoke select on public.event_photo_folders, public.event_workspaces from authenticated;
grant select (event_id, folder_url, folder_path, photo_count, counted_at, count_error, marked_uploaded_at, marked_uploaded_by, created_at, updated_at,
              no_photos_at, no_photos_by, no_photos_reason, drive_problem)
  on public.event_photo_folders to authenticated;
grant select (event_id, folder_url, folder_path, files, synced_at, sync_error, copied_from, copied_at, created_at,
              updated_at, drive_problem, photos_error, file_problems, copy_left_out, copy_unclear)
  on public.event_workspaces to authenticated;

-- The address of a photo folder the app stopped at: for the event's OC and the Events team, to put it right.
create function public.held_photo_folder(event uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select 'https://drive.google.com/drive/folders/' || f.folder_id from public.event_photo_folders f
  where f.event_id = event and private.photos_held(f.drive_problem) and (public.is_event_oc(event) or public.has_role('events'));
$$;
revoke all on function public.held_photo_folder(uuid) from public, anon;
grant execute on function public.held_photo_folder(uuid) to authenticated;

-- The address of a workspace that turned out to be another event's: for the Events team, to put it right.
create function public.held_workspace_folder(event uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select 'https://drive.google.com/drive/folders/' || w.folder_id from public.event_workspaces w
  where w.event_id = event and w.drive_problem = 'conflict' and public.has_role('events');
$$;
revoke all on function public.held_workspace_folder(uuid) from public, anon;
grant execute on function public.held_workspace_folder(uuid) to authenticated;

-- The address of the folder in dispute (same name, or shared with another event): it may be somebody else's, so only
-- for the Events team, who decide (resolve_event_folder()).
create function public.folder_candidate(event uuid, folder_kind text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.candidate_url from (
    select w.event_id, 'workspace' as kind, w.candidate_url from public.event_workspaces w
    union all select f.event_id, 'photos', f.candidate_url from public.event_photo_folders f
  ) c
  where c.event_id = event and c.kind = folder_kind and public.has_role('events');
$$;
revoke all on function public.folder_candidate(uuid, text) from public, anon;
grant execute on function public.folder_candidate(uuid, text) to authenticated;

-- For the Events team: members' events whose album others can open, folders in dispute, and workspaces the app stopped at that may still
-- hold a link to a photo folder that is held or replaced (their info Doc cannot be written again). Nothing is
-- changed in Drive by itself.
create function public.drive_repairs()
returns table (event_id uuid, title text, starts_at timestamptz, photos_problem text, photos_url text, workspace_problem text, workspace_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, e.starts_at,
         case when private.photos_held(f.drive_problem) then f.drive_problem end,
         case when private.photos_held(f.drive_problem) then 'https://drive.google.com/drive/folders/' || f.folder_id end,
         w.drive_problem,
         case when w.drive_problem = 'conflict' then 'https://drive.google.com/drive/folders/' || w.folder_id else w.folder_url end
  from public.events e
  left join public.event_photo_folders f on f.event_id = e.id
  left join public.event_workspaces w on w.event_id = e.id
  where public.has_role('events')
    and (f.drive_problem = 'guests'
         or (e.status in ('confirmed', 'understaffed', 'completed') and (f.drive_problem in ('conflict', 'namesake') or w.drive_problem in ('conflict', 'namesake')))
         or (w.drive_problem is not null and w.drive_problem <> 'access' and w.folder_id is not null
             and (w.photos_folder_id is not null or w.photos_shortcut_id is not null
                  or exists (select 1 from public.drive_old_exports o where o.event_id = e.id and o.kind = 'photos_link'))
             and (private.photos_held(f.drive_problem) or w.photos_folder_id is distinct from f.folder_id)))
  order by e.starts_at desc;
$$;
revoke all on function public.drive_repairs() from public, anon;
grant execute on function public.drive_repairs() to authenticated;

-- Whether the weekly look at members' albums (below) keeps up, for the Events team.
create function public.album_checks()
returns table (albums int, overdue int)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int, (count(*) filter (where f.checked_at is null or f.checked_at < now() - interval '8 days'))::int
  from public.event_photo_folders f join public.events e on e.id = f.event_id
  where public.has_role('events') and f.folder_id is not null and e.audience = 'members';
$$;
revoke all on function public.album_checks() from public, anon;
grant execute on function public.album_checks() to authenticated;

-- … and "Get inspired" links only what lib/driveProblems.ts folderUsable() lets through.
do $$
declare
  def text := pg_get_functiondef('public.inspiration_events()'::regprocedure);
begin
  if position('         f.folder_url,' in def) = 0 then
    raise exception 'inspiration_events() looks different than expected';
  end if;
  execute replace(def, '         f.folder_url,', '         case when f.drive_problem is null or f.drive_problem in (''access'', ''name_taken'') then f.folder_url end,');
end;
$$;

-- ── Refreshing by itself ────────────────────────────────────────────────────
-- Also when a running event is cancelled (the Doc's status) and when details in the info Doc change.
create or replace function private.workspace_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  runs constant boolean := new.status in ('confirmed', 'understaffed', 'completed');
  ran constant boolean := old.status in ('confirmed', 'understaffed', 'completed');
  changed constant boolean :=
    (old.title, old.starts_at, old.ends_at, old.audience, old.status, old.location, old.address_country, old.address_street, old.address_postal_code, old.address_city,
     old.meeting_point, old.meeting_country, old.meeting_street, old.meeting_postal_code, old.meeting_city, old.meeting_time,
     old.capacity, old.price_cents, old.helpers_needed, old.category_id, old.format_id)
    is distinct from
    (new.title, new.starts_at, new.ends_at, new.audience, new.status, new.location, new.address_country, new.address_street, new.address_postal_code, new.address_city,
     new.meeting_point, new.meeting_country, new.meeting_street, new.meeting_postal_code, new.meeting_city, new.meeting_time,
     new.capacity, new.price_cents, new.helpers_needed, new.category_id, new.format_id);
begin
  if (runs and not ran)
     or (changed and exists (select 1 from public.event_workspaces w where w.event_id = new.id and w.folder_id is not null)) then
    perform private.enqueue_workspace_sync(new.id);
  elsif runs and (old.title, old.starts_at, old.audience, old.category_id, old.format_id) is distinct from (new.title, new.starts_at, new.audience, new.category_id, new.format_id)
     and exists (select 1 from public.event_photo_folders f where f.event_id = new.id and f.folder_id is not null) then
    perform private.enqueue_job('drive.ensure_folder', jsonb_build_object('event_id', new.id), 'drive.ensure_folder:' || new.id, new.id, true);
  end if;
  return null;
end;
$$;
revoke all on function private.workspace_on_event() from public, anon, authenticated;

-- ── Looking again ───────────────────────────────────────────────────────────
do $$
declare
  def text := pg_get_functiondef('private.schedule_photo_jobs()'::regprocedure);
begin
  -- A stopped workspace, or one without its photo link, is looked at again every hour: Drive's listings and
  -- permissions lag behind, and somebody may have put the folder back. (Photo folders: the hourly count.)
  if position('  return n;' in def) = 0 then
    raise exception 'schedule_photo_jobs() has no end to add to';
  end if;
  def := replace(def, '  return n;', '  for e in
    select w.event_id as id from public.event_workspaces w join public.events ev on ev.id = w.event_id
    where (w.drive_problem is not null or w.photos_error is not null or w.file_problems <> ''{}'') and w.updated_at < now() - interval ''1 hour''
      and ev.status in (''confirmed'', ''understaffed'', ''completed'') and ev.starts_at > now() - interval ''30 days''
  loop
    perform private.enqueue_workspace_sync(e.id, ''0'');
    n := n + 1;
  end loop;
  -- Who can open an album is only known by asking, whatever the age of its event: each once after the release, those
  -- of members'' events every week. A few at a time; one that failed is asked again the next day.
  for e in
    select f.event_id as id from public.event_photo_folders f join public.events ev on ev.id = f.event_id
    where f.folder_id is not null
      and (f.checked_at is null or (ev.audience = ''members'' and f.checked_at < now() - interval ''7 days''))
      and (f.check_asked_at is null or f.check_asked_at < now() - interval ''1 day'')
    order by (ev.audience = ''members'') desc, f.check_asked_at nulls first, ev.starts_at desc
    limit 10
    for update of f skip locked
  loop
    update public.event_photo_folders set check_asked_at = now() where event_id = e.id;
    perform private.enqueue_job(''drive.count_photos'', jsonb_build_object(''event_id'', e.id), ''drive.count_photos:'' || e.id, e.id, true);
    n := n + 1;
  end loop;
  return n;');
  execute def;
end;
$$;

-- ── New names for the workspace jobs ────────────────────────────────────────
-- The previous version finds Docs by name. After this migration it
-- meets only job kinds it does not know: they fail there and are tried again by the new version. No workspace
-- is exported again by the migration; each follows with its event's next change.
create or replace function private.enqueue_workspace_sync(event uuid, delay interval default '20 seconds')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.events e where e.id = event and e.source = 'platform') then
    return;
  end if;
  perform private.enqueue_job('drive.workspace_sync', jsonb_build_object('event_id', event), 'drive.workspace_sync:' || event, event, true, delay);
end;
$$;
revoke all on function private.enqueue_workspace_sync(uuid, interval) from public, anon, authenticated;

do $$
declare
  def text := pg_get_functiondef('public.copy_workspace_material(uuid, uuid)'::regprocedure);
begin
  if position('drive.copy_material' in def) = 0 then
    raise exception 'copy_workspace_material() looks different than expected';
  end if;
  execute replace(def, 'drive.copy_material', 'drive.workspace_copy');
end;
$$;

update public.jobs set
  idempotency_key = replace(replace(idempotency_key, 'drive.sync_workspace:', 'drive.workspace_sync:'), 'drive.copy_material:', 'drive.workspace_copy:'),
  kind = case kind when 'drive.sync_workspace' then 'drive.workspace_sync' else 'drive.workspace_copy' end
where kind in ('drive.sync_workspace', 'drive.copy_material') and status in ('pending', 'failed');

-- ── "Reset demo data" knows the new tables ─────────────────────────────────
do $$
declare
  def text := pg_get_functiondef('private.staging_wipe_lists'::regproc);
begin
  if position('''calendar_feeds'',' in def) = 0 then
    raise exception 'staging_wipe_lists() looks different than expected';
  end if;
  execute replace(def, '''calendar_feeds'',', '''calendar_feeds'', ''drive_claims'', ''drive_containers'', ''drive_copies'', ''drive_old_exports'',');
end;
$$;

-- ── The fake Drive (local and staging) behaves like Drive ───────────────────
alter table public.fake_drive_folders
  add column trashed boolean not null default false,
  add column stamp jsonb,
  -- Who the folder is shared with besides its parent's people.
  add column shared_with text[] not null default '{}';
alter table public.fake_drive_files
  add column trashed boolean not null default false,
  add column stamp jsonb;

-- Demo data and tests delete fake folders for good; the semester folder is then made again. (A folder that is
-- gone from real Drive is an error for IT; nothing deletes from this table there.)
create function private.forget_fake_container()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.drive_containers c where old.id in (c.folder_id, c.reserved_id);
  return null;
end;
$$;
revoke all on function private.forget_fake_container() from public, anon, authenticated;
create trigger fake_drive_folders_forget after delete on public.fake_drive_folders
  for each row execute function private.forget_fake_container();
