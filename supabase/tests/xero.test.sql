-- Xero sync tables and guards (migration …132923_xero_sync). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'pgtap-xero-admin@example.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'pgtap-xero-advisor@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'Test Xero Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000f2', 'Test Xero Advisor', 'advisor');

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select is((select value from public.xero_settings where key = 'account.default'), '200', 'seeded with the WS sales account');
select ok(not exists (select 1 from public.xero_settings where key = 'cutover_date'), 'no cutover date until go-live, so nothing is sent');
select ok(not has_table_privilege('anon', 'public.xero_settings', 'select'), 'anon can''t read xero settings');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000f2');  -- advisor
select is((select count(*)::int from public.xero_settings), 5, 'staff can read xero settings');
update public.xero_settings set value = '999' where key = 'account.default';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');  -- admin
select is((select value from public.xero_settings where key = 'account.default'), '200', 'an advisor can''t change them');
update public.xero_settings set value = '201' where key = 'account.default';
select is((select value from public.xero_settings where key = 'account.default'), '201', 'an admin can');
select throws_ok($$ insert into public.xero_settings (key, value) values ('x', 'y') $$, '42501', null, 'nobody adds settings through the app');

-- A stored Xero ID can't be changed or cleared (that's what stops a re-push).
reset role;
update public.invoices set xero_invoice_id = 'xero-1' where id = 'd0000000-0000-4000-8000-000000000001';
select throws_ok($$ update public.invoices set xero_invoice_id = null where id = 'd0000000-0000-4000-8000-000000000001' $$,
  'P0001', 'The Xero link can''t be changed once it''s set.', 'a Xero ID can''t be cleared');
select lives_ok($$ update public.invoices set xero_sync_status = 'sent', xero_error = null where id = 'd0000000-0000-4000-8000-000000000001' $$,
  'the sync can still update its status');

select * from finish();
rollback;
