-- ============================================================
-- MESA Events Platform – the attendance list's statistics questions are
-- required (round 2026-12-19).
--
-- University, exchange programme, nationality and ESNcard are needed for
-- funding applications (the universities and other funders ask how many
-- participants came from where). They are still only counted per event
-- (public.event_stats) and never stored with the participant's name; the
-- data processing notice (legal/, notice_version 2026-12-19) names the
-- funding as the legitimate interest (Art. 6(1)(f) GDPR).
-- ============================================================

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
  if nat is null or uni is null or prog is null or esn_card is null then
    raise exception 'Please answer every question (university, programme, nationality, ESNcard)' using errcode = '23514';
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
    (event, 'nationality', nat, 1),
    (event, 'university', uni, 1),
    (event, 'exchange_program', prog, 1),
    (event, 'esn_card', case when esn_card then 'yes' else 'no' end, 1)
  on conflict (event_id, question, answer) do update set total = s.total + 1;
end;
$$;
