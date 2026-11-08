-- The last active admin can't be demoted, deactivated or deleted. Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Start from a known state: no other active admins in this transaction.
update public.staff set active = false where role = 'admin';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'pgtap-only-admin@example.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'pgtap-second-admin@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'Only Admin', 'admin');

select throws_ok($$ update public.staff set role = 'advisor' where id = '00000000-0000-0000-0000-0000000000e1' $$,
  'P0001', null, 'last admin cannot be demoted');
select throws_ok($$ update public.staff set active = false where id = '00000000-0000-0000-0000-0000000000e1' $$,
  'P0001', null, 'last admin cannot be deactivated');
select throws_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-0000000000e1' $$,
  'P0001', null, 'last admin''s login cannot be deleted');

insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000e2', 'Second Admin', 'admin');
select lives_ok($$ update public.staff set role = 'advisor' where id = '00000000-0000-0000-0000-0000000000e1' $$,
  'with another admin, the first can be demoted');
select throws_ok($$ update public.staff set active = false where id = '00000000-0000-0000-0000-0000000000e2' $$,
  'P0001', null, 'the remaining admin is now protected');
select lives_ok($$ update public.staff set full_name = 'Renamed Admin' where id = '00000000-0000-0000-0000-0000000000e2' $$,
  'other edits to the last admin still work');

select * from finish();
rollback;
