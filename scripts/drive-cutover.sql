-- What is still open at the release with the event folders (docs/DEPLOY.md, "Releases that change the Drive jobs").
-- Reads only. For the SQL editor of production: right after the release while the jobs are paused, after resuming,
-- and until every "still open" is 0.
with folders as (
  select 'workspace' as kind, event_id, folder_id, candidate_id, drive_problem,
         -- The migration forgets the stored Docs: an id here is one the new version made, after it had looked at the folder.
         (info_doc_id is not null) as checked
  from public.event_workspaces
  union all
  select 'photos', event_id, folder_id, candidate_id, drive_problem, checked_at is not null from public.event_photo_folders
)
select 1 as step, 'Jobs' as topic, case when exists (select 1 from private.config where key = 'job_runner_url') then 'running'
         when exists (select 1 from private.config where key = 'job_runner_url_paused') then 'PAUSED: resume them (step 5)' else 'no address at all' end as what,
       (select count(*) from public.jobs where status = 'running') as still_open
union all select 2, 'Jobs', 'waiting or failed: ' || kind, count(*) from public.jobs where status in ('pending', 'failed', 'dead') and kind like 'drive.%' group by kind
union all select 3, 'Jobs', 'of the version before, never to run again', count(*) from public.jobs where kind in ('drive.sync_workspace', 'drive.copy_material') and status <> 'done'
union all select 4, 'Folder ids', kind || ': not yet confirmed in Drive' || case kind when 'photos' then ' (the app does this by itself)' else ' (looked at with the event''s next change)' end,
       count(*) filter (where not checked) from folders where folder_id is not null group by kind
union all select 5, 'Folder ids', kind || ': stopped, ' || drive_problem, count(*) from folders where drive_problem is not null group by kind, drive_problem
union all select 6, 'Folder ids', kind || ': the same folder for more than one event', count(*) - count(distinct coalesce(folder_id, candidate_id)) from folders where coalesce(folder_id, candidate_id) is not null group by kind
union all select 7, 'Series', category || ' / ' || name || ': no folder yet', 0 from public.drive_series s
  where folder_choice is null and not exists (select 1 from public.drive_containers c where c.path = 'series:' || s.id and c.folder_id is not null)
union all select 8, 'Series', 'running events without one', count(*) from public.event_workspaces where drive_problem = 'series'
union all select 9, 'Photo places set up', path, 0 from public.drive_containers where path ~ '^(Public|Internal) Events' and folder_id is not null
  and root_id in (select root_id from public.drive_containers where path = 'Public Events')
union all select 10, 'Old exports', kind || ': not dealt with yet', count(*) filter (where settled_at is null) from public.drive_old_exports group by kind
order by 1, 3;
