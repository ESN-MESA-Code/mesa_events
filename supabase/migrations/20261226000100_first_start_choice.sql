-- ============================================================
-- First sign-in: the MESA Academy or straight to the app (2026-12-26).
--
-- After the confidentiality rules and the visibility step a new member is
-- asked once where to start. profiles.first_start remembers the answer;
-- null: not asked yet. Members who have used the app before are not asked.
-- ============================================================

alter table public.profiles add column first_start text
  constraint profiles_first_start_check check (first_start in ('academy', 'app'));

update public.profiles p set first_start = 'app'
where p.onboarding_completed_at is not null
   or exists (select 1 from public.organiser_acknowledgements a where a.email = p.email);

/** The signed-in member's answer; the first one counts. */
create or replace function public.choose_first_start(choice text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  kept text;
begin
  if not public.is_workspace_member() then
    raise exception 'Please sign in' using errcode = '42501';
  end if;
  if choice is null or choice not in ('academy', 'app') then
    raise exception 'Unknown choice' using errcode = '22023';
  end if;
  update public.profiles p set first_start = coalesce(p.first_start, choice)
  where p.id = auth.uid()
  returning p.first_start into kept;
  return kept;
end;
$$;
revoke all on function public.choose_first_start(text) from public, anon;
grant execute on function public.choose_first_start(text) to authenticated;

-- Whether to ask, with the rest of what every page needs to know about the viewer.
create or replace function public.my_context()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'email', public.auth_email(),
    'accepted', public.is_workspace_member(),
    'roles', to_jsonb(public.my_roles()),
    'first_start', (select p.first_start from public.profiles p where p.id = auth.uid())
  )
  where public.is_workspace_account();
$$;
