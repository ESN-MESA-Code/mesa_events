-- ============================================================
-- MESA Events Platform – the executive board is every position
-- (round 2026-12-19).
--
-- Before, "executive" was its own Google group, and people who held a
-- position (Events, Comms, Finance, HR …) were often missing from it.
-- Now everyone with a position role counts as executive board:
-- has_role('executive') is true for events, comms, finance, treasurer,
-- hr, vice_president and board, and still for the executives group
-- (positions without a team of their own in the app). The Board role
-- sees every team page (the app decides that; the database lets the
-- executive board read what executives always could).
--
-- Mirrors lib/roles.ts (POSITION_ROLES, hasRole, isTeam).
-- ============================================================

create or replace function public.has_role(wanted public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member()
     and exists (
       select 1 from public.role_members r
       where r.email = public.auth_email()
         and (r.role = wanted
              or (wanted = 'finance' and r.role = 'treasurer')
              or (wanted = 'executive' and r.role in ('events', 'comms', 'finance', 'treasurer', 'hr', 'vice_president', 'board')))
     );
$$;

-- Every position sees every event (HR and the Vice President too, now
-- that they are on the executive board).
create or replace function public.is_team()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_workspace_member()
     and exists (
       select 1 from public.role_members r
       where r.email = public.auth_email()
         and r.role in ('events', 'comms', 'finance', 'treasurer', 'executive', 'hr', 'vice_president', 'board')
     );
$$;

create or replace function public.is_board()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('board');
$$;

revoke all on function public.is_board() from public;
grant execute on function public.is_board() to authenticated;
