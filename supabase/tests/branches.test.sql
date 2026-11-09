-- Branches (migration …20261110000000_branches). Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Truganina = …001 (all the seed data), The North = …002.
update public.locations set number_prefix = 'N', number_start = 1001 where code = 'north';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'pgtap-br-tru@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'pgtap-br-north@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'pgtap-br-both@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'pgtap-br-new@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Tru Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', 'North Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000a3', 'Both Advisor', 'advisor'),
  ('00000000-0000-0000-0000-0000000000a4', 'New Mechanic', 'mechanic');
insert into public.staff_locations (staff_id, location_id) values
  ('00000000-0000-0000-0000-0000000000a1', 'b1a00000-0000-4000-8000-000000000001'),
  ('00000000-0000-0000-0000-0000000000a2', 'b1a00000-0000-4000-8000-000000000002'),
  ('00000000-0000-0000-0000-0000000000a3', 'b1a00000-0000-4000-8000-000000000001'),
  ('00000000-0000-0000-0000-0000000000a3', 'b1a00000-0000-4000-8000-000000000002');

create function pg_temp.act_as(uid uuid, branch text default '') returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true),
         set_config('request.headers', json_build_object('x-location', branch)::text, true);
$$;

-- The North starts empty and can't see Truganina.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.customers) + (select count(*)::int from public.invoices)
        + (select count(*)::int from public.invoice_lines) + (select count(*)::int from public.payments), 0,
  'The North sees none of Truganina''s customers, invoices, lines or payments');
select lives_ok($$ insert into public.customers (id, first_name) values ('e5000000-0000-4000-8000-000000000001', 'North Person') $$,
  'The North adds its own customer');
select is((select location_id::text from public.customers where id = 'e5000000-0000-4000-8000-000000000001'),
  'b1a00000-0000-4000-8000-000000000002', 'it lands in The North by default');
select throws_ok($$ insert into public.customers (first_name, location_id) values ('Sneaky', 'b1a00000-0000-4000-8000-000000000001') $$,
  '42501', null, 'and can''t write into Truganina');
insert into public.invoices (id, doc_type, customer_id) values ('e5000000-0000-4000-8000-000000000002', 'invoice', 'e5000000-0000-4000-8000-000000000001');
select is((select job_card_number from public.invoices where id = 'e5000000-0000-4000-8000-000000000002'), 'N1001',
  'its own numbering (prefix and starting number)');
select throws_ok($$ insert into public.invoices (doc_type, customer_id) values ('invoice', 'c0000000-0000-4000-8000-000000000001') $$,
  'P0001', 'That belongs to another branch.', 'can''t link a Truganina customer even knowing its id');

-- Truganina doesn't see The North; its numbering is untouched.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.customers where id = 'e5000000-0000-4000-8000-000000000001'), 0, 'Truganina can''t see The North''s customer');
select ok((select count(*) from public.customers) > 0, 'Truganina still sees its own customers');
select throws_ok($$ select public.delete_test_document('e5000000-0000-4000-8000-000000000002') $$,
  'P0001', 'That document doesn''t exist (already deleted?).', 'developer-mode delete can''t reach another branch');

-- Two-branch login: the switcher's header picks the branch; a header for a branch you lack is ignored.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a3', 'b1a00000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.customers), 1, 'a two-branch login working in The North sees only The North');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', 'b1a00000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.customers), 1, 'asking for a branch you don''t have falls back to your own');

-- Branch access is for the developers: admins can't grant it, except a new login gets theirs.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ insert into public.staff_locations values ('00000000-0000-0000-0000-0000000000a1', 'b1a00000-0000-4000-8000-000000000002') $$,
  '42501', null, 'an admin can''t give anyone (or themselves) another branch');
select lives_ok($$ select public.grant_current_branch('00000000-0000-0000-0000-0000000000a4') $$, 'a brand-new login gets the admin''s branch');
select throws_ok($$ select public.grant_current_branch('00000000-0000-0000-0000-0000000000a3') $$,
  'P0001', 'Branch access for existing staff is set by the developers.', 'but not someone who already has a branch');
select is((select count(*)::int from public.staff where id = '00000000-0000-0000-0000-0000000000a2'), 0, 'staff of other branches are hidden');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a4');
select is((select count(*)::int from public.staff_locations), 1, 'the new login can read only its own branch access');

select * from finish();
rollback;
