-- Appreciation, 2026-12-14: Home's reminder "Pass some sugar on".
--
-- When the signed-in member last wrote a sugar note (anonymous ones count
-- too). Only ever about the caller: nobody else can ask when someone wrote.
--
-- down: drop function public.sugar_last_sent();
--       (supabase/rollback/20261213_appreciation.down.sql)

create or replace function public.sugar_last_sent()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(n.created_at) from public.sugar_notes n
  where n.author_member_id = auth.uid() and public.is_workspace_member();
$$;
revoke all on function public.sugar_last_sent() from public, anon;
grant execute on function public.sugar_last_sent() to authenticated, service_role;
