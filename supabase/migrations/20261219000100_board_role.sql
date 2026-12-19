-- ============================================================
-- MESA Events Platform – the Board as a role (round 2026-12-19).
-- The Board (GROUP_BOARD: e.g. President, Vice President, Treasurer)
-- sees every team page; the executive board is everyone who holds a
-- position (20261219000200_executive_board.sql). A new enum value cannot
-- be used in the transaction that adds it, so this file only adds it.
-- ============================================================

alter type public.app_role add value if not exists 'board';
