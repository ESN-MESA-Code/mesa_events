-- ============================================================
-- MESA Events Platform – no Drive workspace for history (2026-12-22)
--
-- Events imported from the bot's Sheet (source 'bot_archive') stay out of the
-- workflows (round 2026-10-29: no Comms overview, photo jobs or staffing).
-- The workspace triggers (2026-12-21) queued a drive.sync_workspace for them
-- too – on the import's status change to completed. The one function every
-- trigger goes through now skips anything not made on the platform, and the
-- jobs already queued for history go.
-- ============================================================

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
  perform private.enqueue_job('drive.sync_workspace', jsonb_build_object('event_id', event), 'drive.sync_workspace:' || event, event, true, delay);
end;
$$;
revoke all on function private.enqueue_workspace_sync(uuid, interval) from public, anon, authenticated;

delete from public.jobs j
using public.events e
where j.kind = 'drive.sync_workspace' and j.event_id = e.id and e.source <> 'platform';
