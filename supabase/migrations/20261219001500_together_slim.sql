-- ============================================================
-- MESA Events Platform – a simpler Together page (round 2026-12-19).
--
-- The Constellation, the Semester Quilt and show mode (the projector
-- slideshow) are gone; the website's Together page keeps the semester's
-- numbers (site_semester_stats) and the sugar notes (site_notes), and
-- members keep Semester Wrapped (wrapped_me). The functions and the view
-- that only fed the removed visuals go with them. The members' Quilt and
-- Constellation settings stay in profiles (unused; harmless) – the notes
-- setting (visibility_screens) still decides about notes on the website.
-- ============================================================

drop view if exists public.site_quilt;
drop function if exists private.site_quilt_rows();
drop function if exists public.show_data(text, text);
drop function if exists public.together_data(text);
drop function if exists public.together_details(text);
