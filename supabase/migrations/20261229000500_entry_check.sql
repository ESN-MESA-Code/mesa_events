-- One answer for the app's gate, proxy.ts, on every request (2026-12-29).
--
-- The app checks the signature of the login token itself since today, instead
-- of asking the Auth server on every page. A token stays valid for up to an
-- hour, so this looks up what only the database knows: that the session was
-- not ended (signed out, account deleted) and the account is not blocked.
--   'signed_out'  no session of a Workspace account any more: to /login
--   'rules'       has not accepted the current confidentiality rules
--   'ok'          a member (public.is_workspace_member())
create function public.entry_check()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not public.is_workspace_account() or not exists (
      select 1
      from auth.sessions s
      join auth.users u on u.id = s.user_id
      where s.id::text = auth.jwt() ->> 'session_id'
        and s.user_id = auth.uid()
        and (s.not_after is null or s.not_after > now())
        and (u.banned_until is null or u.banned_until <= now())
        and u.deleted_at is null
    ) then 'signed_out'
    when not public.is_workspace_member() then 'rules'
    else 'ok'
  end;
$$;
revoke all on function public.entry_check() from public, anon;
grant execute on function public.entry_check() to authenticated;
