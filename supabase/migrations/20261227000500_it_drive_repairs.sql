-- IT owns Drive repairs. Keep ordinary scheduling, series selection and event editing unchanged.
-- Retain the audited folder replacement, collision checks and job enqueue logic.
do $migration$
declare
  fn regprocedure;
  def text;
  role_check constant text := 'public.has_role(''events'')';
begin
  foreach fn in array array[
    'public.drive_repairs()'::regprocedure,
    'public.album_checks()'::regprocedure,
    'public.folder_candidate(uuid,text)'::regprocedure,
    'public.held_workspace_folder(uuid)'::regprocedure,
    'public.held_photo_folder(uuid)'::regprocedure,
    'public.choose_series_folder(uuid)'::regprocedure,
    'public.resolve_event_folder(uuid,text,text)'::regprocedure
  ] loop
    def := pg_get_functiondef(fn);
    if strpos(def, role_check) = 0 then
      raise exception 'Unexpected Drive repair permission check in %', fn;
    end if;
    def := replace(def, role_check, 'public.has_role(''admin'')');
    def := replace(def, 'the Events team', 'IT');
    if fn = 'public.drive_repairs()'::regprocedure then
      -- A missing event series belongs in Description. A contested series folder still needs IT.
      def := replace(def, '''series'', ''series_folder''', '''series_folder''');
    end if;
    execute def;
  end loop;

  -- IT may retry a stopped sync, without acquiring the right to create ordinary event workspaces.
  def := pg_get_functiondef('public.request_workspace_sync(uuid)'::regprocedure);
  if strpos(def, 'if not (public.is_event_staff(event) or public.has_role(''events'')) then') = 0 then
    raise exception 'Unexpected workspace sync permission check';
  end if;
  execute replace(def, 'if not (public.is_event_staff(event) or public.has_role(''events'')) then',
    'if public.has_role(''admin'') and e.status in (''confirmed'', ''understaffed'', ''completed'')
       and exists (select 1 from public.event_workspaces x where x.event_id = event and x.folder_id is not null and x.drive_problem is not null) then
      perform private.enqueue_workspace_sync(event, ''0'');
      return;
    end if;
    if not (public.is_event_staff(event) or public.has_role(''events'')) then');
end;
$migration$;
