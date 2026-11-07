-- B1b: staff and roles.
-- A Supabase auth user has NO access to app data unless they have an active row here.
-- Every later table's RLS policies should call private.staff_role().
--
-- Roles (assumed from the WS admin sections, confirm with the business):
--   admin    - manages staff and settings
--   advisor  - front counter: bookings, customers, invoices
--   mechanic - the floor: job cards
-- Role is text + check (not an enum) so adding a role is a one-line migration.

create table public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) > 0),
  role text not null check (role in ('admin', 'advisor', 'mechanic')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Remote has auto-RLS on; this makes local and remote identical.
alter table public.staff enable row level security;

-- private is not exposed through the Data API, so this function can't be called over REST.
create schema if not exists private;

-- Role of the signed-in user, or null if they aren't active staff.
-- security definer so policies can read staff without recursing into staff's own RLS.
create function private.staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
  from public.staff s
  where s.id = (select auth.uid())
    and s.active
$$;

revoke all on function private.staff_role() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.staff_role() to authenticated;

-- Don't rely on the project's auto-expose setting (local stacks auto-grant ALL,
-- including TRUNCATE, which bypasses RLS). Revoke, then grant only what's needed.
-- anon gets nothing.
revoke all on public.staff from anon, authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant all on public.staff to service_role;

-- (select ...) wrapper makes Postgres evaluate the function once per statement, not per row.
create policy "active staff can read staff"
  on public.staff for select to authenticated
  using ((select private.staff_role()) is not null);

create policy "admins can add staff"
  on public.staff for insert to authenticated
  with check ((select private.staff_role()) = 'admin');

create policy "admins can edit staff"
  on public.staff for update to authenticated
  using ((select private.staff_role()) = 'admin')
  with check ((select private.staff_role()) = 'admin');

create policy "admins can remove staff"
  on public.staff for delete to authenticated
  using ((select private.staff_role()) = 'admin');
