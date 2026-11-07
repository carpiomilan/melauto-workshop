-- Run on the TARGET database before restoring schema.sql.
--
-- A new Supabase database grants every new table/function/sequence in `public` to
-- anon and authenticated by default. pg_dump only replays the grants a table HAS, not
-- the ones our migrations REVOKED, so restoring onto those defaults silently reopens
-- tables (the restore test caught anon reading public.staff and authenticated able to
-- TRUNCATE it). Making the target fail-closed first, like the live project, means the
-- dump's own GRANTs rebuild exactly the original access.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;
