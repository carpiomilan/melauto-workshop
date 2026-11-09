-- B2 core schema: access rules and the invariants enforced in the database.
-- Runs against the seeded local DB (supabase db reset). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'pgtap-admin@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'pgtap-advisor@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'pgtap-mechanic@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'pgtap-outsider@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Test Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', 'Test Advisor', 'advisor'),
  ('00000000-0000-0000-0000-0000000000a3', 'Test Mechanic', 'mechanic');

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- ---- Access ----------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a3');  -- mechanic
select is((select count(*) from public.customers), 6::bigint, 'mechanic sees customers');
select lives_ok($$ insert into public.customers (first_name, last_name) values ('New', 'Walkin') $$,
  'mechanic can add a customer');
select lives_ok($$ update public.vehicles set odometer = 85000 where rego = 'FAK001' $$,
  'mechanic can edit a vehicle');
select is_empty($$ delete from public.customers where last_name = 'Walkin' returning id $$,
  'mechanic cannot delete customers');
select throws_ok($$ insert into public.payments (invoice_id, amount, method)
                    values ('d0000000-0000-4000-8000-000000000002', 10, 'cash') $$,
  '42501', null, 'mechanic cannot record payments');
select throws_ok($$ insert into public.vehicle_rego_history (vehicle_id, rego)
                    values ('a0000000-0000-4000-8000-000000000001', 'HACK1') $$,
  '42501', null, 'nobody writes rego history directly');
select throws_ok($$ truncate public.customers cascade $$, '42501', null, 'mechanic cannot truncate');
select isnt_empty($$ delete from public.invoice_lines
                     where invoice_id = 'd0000000-0000-4000-8000-000000000005' and line_no = 2 returning id $$,
  'mechanic can remove a line from an open job card');
select throws_ok($$ delete from public.invoice_lines where invoice_id = 'd0000000-0000-4000-8000-000000000001' and line_no = 1 $$,
  'P0001', null, 'mechanic still cannot remove a line from a finalised invoice');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a4');  -- signed in, not staff
select is((select count(*) from public.customers), 0::bigint, 'non-staff sees no customers');
select is((select count(*) from public.invoices), 0::bigint, 'non-staff sees no invoices');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');  -- advisor
select lives_ok($$ insert into public.payments (invoice_id, amount, method)
                   values ('d0000000-0000-4000-8000-000000000002', 100, 'eftpos') $$,
  'advisor can record a payment');
select lives_ok($$ update public.invoices set balance_due = 466.50 where invoice_number = 'TEST-1002' $$,
  'balance_due can change on a finalised invoice (payments)');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');  -- admin
select isnt_empty($$ delete from public.bookings where title like 'FAK006%' returning id $$,
  'admin can delete a booking');

-- ---- Finalised invoices are locked ------------------------------------------
select throws_ok($$ update public.invoices set total = 1 where invoice_number = 'TEST-1001' $$,
  'P0001', null, 'finalised total cannot change');
select throws_ok($$ update public.invoices set customer_id = 'c0000000-0000-4000-8000-000000000002'
                    where invoice_number = 'TEST-1001' $$,
  'P0001', null, 'finalised customer cannot change');
select throws_ok($$ delete from public.invoices where invoice_number = 'TEST-1001' $$,
  'P0001', null, 'finalised invoice cannot be deleted, even by admin');
select throws_ok($$ insert into public.invoice_lines (invoice_id, line_no, description, line_amount)
                    values ('d0000000-0000-4000-8000-000000000001', 9, 'Sneaky extra', 50) $$,
  'P0001', null, 'cannot add a line to a finalised invoice');
select throws_ok($$ update public.invoice_lines set line_amount = 1
                    where invoice_id = 'd0000000-0000-4000-8000-000000000001' and line_no = 1 $$,
  'P0001', null, 'cannot change a line on a finalised invoice');
select throws_ok($$ delete from public.invoice_lines where invoice_id = 'd0000000-0000-4000-8000-000000000001' $$,
  'P0001', null, 'cannot delete lines from a finalised invoice');
-- Voiding by staff has its own rules (void_credit.test.sql); here, as the importer would,
-- just to show voiding is one way.
select set_config('role', 'postgres', true);
select lives_ok($$ update public.invoices set voided = true where invoice_number = 'TEST-1003' $$,
  'a finalised invoice can be voided (importer path)');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');  -- admin
select throws_ok($$ update public.invoices set voided = false where invoice_number = 'TEST-1003' $$,
  'P0001', null, 'voiding is one way');
select lives_ok($$ insert into public.invoice_lines (invoice_id, line_no, line_type, description, quantity, unit_price, unit_gst, line_amount)
                   values ('d0000000-0000-4000-8000-000000000004', 1, 'labour', 'Diagnose brakes', 1, 140, 14, 140) $$,
  'open job card is still editable');
select throws_ok($$ update public.invoices set discount_total = 10 where invoice_number = 'TEST-1001' $$,
  'P0001', null, 'finalised discount cannot change');

-- ---- Rego history ------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a3');  -- mechanic changes a plate
update public.vehicles set rego = 'NEWPLT' where id = 'a0000000-0000-4000-8000-000000000001';
select is((select rego from public.vehicle_rego_history where vehicle_id = 'a0000000-0000-4000-8000-000000000001'),
  'FAK001', 'old rego kept in history');
select is((select replaced_by from public.vehicle_rego_history where vehicle_id = 'a0000000-0000-4000-8000-000000000001'),
  '00000000-0000-0000-0000-0000000000a3'::uuid, 'history records who changed it');
select is((select count(*) from public.vehicle_rego_history where vehicle_id = 'a0000000-0000-4000-8000-000000000007'),
  1::bigint, 'seed plate change (OLDPLT) is in history');

-- ---- Payments already in Xero ------------------------------------------------
reset role;
update public.payments set xero_payment_id = 'xero-test-1'
  where invoice_id = 'd0000000-0000-4000-8000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$ update public.payments set amount = 1 where xero_payment_id = 'xero-test-1' $$,
  'P0001', null, 'synced payment cannot be edited');
select throws_ok($$ delete from public.payments where xero_payment_id = 'xero-test-1' $$,
  'P0001', null, 'synced payment cannot be deleted');

-- ---- Anonymous ---------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$ select * from public.invoices $$, '42501', null, 'anon has no access to invoices');

select * from finish();
rollback;
