-- RLS check for public.staff. Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fake users (fixed ids so the test is readable).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'pgtap-admin@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'pgtap-mechanic@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'pgtap-outsider@example.test'),
  ('00000000-0000-0000-0000-00000000000d', 'pgtap-inactive@example.test');

insert into public.staff (id, full_name, role, active) values
  ('00000000-0000-0000-0000-00000000000a', 'Test Admin', 'admin', true),
  ('00000000-0000-0000-0000-00000000000b', 'Test Mechanic', 'mechanic', true),
  ('00000000-0000-0000-0000-00000000000d', 'Test Inactive', 'advisor', false);

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Mechanic: reads all staff, can't change anything.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*) from public.staff where full_name like 'Test %'), 3::bigint, 'mechanic sees all staff (incl. inactive)');
select is_empty(
  $$ update public.staff set role = 'admin' where id = '00000000-0000-0000-0000-00000000000b' returning id $$,
  'mechanic cannot promote themselves');
select throws_ok(
  $$ insert into public.staff (id, full_name, role) values ('00000000-0000-0000-0000-00000000000c', 'X', 'admin') $$,
  '42501', null, 'mechanic cannot add staff');
select is_empty(
  $$ delete from public.staff where id = '00000000-0000-0000-0000-00000000000a' returning id $$,
  'mechanic cannot remove staff');
select throws_ok($$ truncate public.staff $$, '42501', null, 'mechanic cannot truncate staff');

-- Signed in but not staff: sees nothing.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*) from public.staff), 0::bigint, 'non-staff user sees nothing');
select throws_ok(
  $$ insert into public.staff (id, full_name, role) values ('00000000-0000-0000-0000-00000000000c', 'Me', 'admin') $$,
  '42501', null, 'non-staff user cannot make themselves staff');

-- Deactivated staff: sees nothing.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*) from public.staff), 0::bigint, 'inactive staff sees nothing');

-- Admin: manages staff.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok(
  $$ insert into public.staff (id, full_name, role) values ('00000000-0000-0000-0000-00000000000c', 'New Advisor', 'advisor') $$,
  'admin can add staff');
select isnt_empty(
  $$ update public.staff set active = false where id = '00000000-0000-0000-0000-00000000000b' returning id $$,
  'admin can deactivate staff');

-- Anonymous: no grant at all.
reset role;
set local role anon;
select throws_ok($$ select * from public.staff $$, '42501', null, 'anon has no access to staff');
select throws_ok($$ select private.staff_role() $$, '42501', null, 'anon cannot call staff_role');

select * from finish();
rollback;
