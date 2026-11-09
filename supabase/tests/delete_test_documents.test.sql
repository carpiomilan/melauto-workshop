-- Deleting test documents before go-live (migration …033432). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'pgtap-del-admin@example.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'pgtap-del-advisor@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'Test Del Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000e2', 'Test Del Advisor', 'advisor');

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- A finalised, part-paid test invoice made in the app.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e2');  -- advisor
insert into public.invoices (id, doc_type, customer_id) values ('e4000000-0000-4000-8000-000000000001', 'invoice', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e4000000-0000-4000-8000-000000000001', 1, 'Test job', 1, 110, 100, 10, 110);
update public.invoices set finalised_at = now() where id = 'e4000000-0000-4000-8000-000000000001';
insert into public.payments (invoice_id, amount, method) values ('e4000000-0000-4000-8000-000000000001', 50, 'cash');

select throws_ok($$ select public.delete_test_document('e4000000-0000-4000-8000-000000000001') $$,
  '42501', 'Only admins can delete test documents.', 'an advisor can''t delete');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000e1');  -- admin
select throws_ok($$ delete from public.invoices where id = 'e4000000-0000-4000-8000-000000000001' $$,
  'P0001', null, 'a plain delete of a finalised invoice is still refused, even for an admin');
select lives_ok($$ select public.delete_test_document('e4000000-0000-4000-8000-000000000001') $$,
  'an admin can delete a test invoice through the function');
select is((select count(*)::int from public.invoices where id = 'e4000000-0000-4000-8000-000000000001')
        + (select count(*)::int from public.invoice_lines where invoice_id = 'e4000000-0000-4000-8000-000000000001')
        + (select count(*)::int from public.payments where invoice_id = 'e4000000-0000-4000-8000-000000000001'), 0,
  'its lines and payments go with it');
select is(current_setting('app.delete_test_document', true), 'off', 'the guards are back on afterwards');
select throws_ok($$ update public.invoices set total = 1 where id = 'd0000000-0000-4000-8000-000000000001' $$,
  'P0001', null, 'and other finalised invoices are still locked');

-- Credit note in the way, imported records, and after go-live.
reset role;
insert into public.invoices (id, doc_type, customer_id, credit_note_for_id) values
  ('e4000000-0000-4000-8000-000000000002', 'credit_note', 'c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002');
insert into public.invoices (id, doc_type, customer_id, imported_id) values
  ('e4000000-0000-4000-8000-000000000003', 'invoice', 'c0000000-0000-4000-8000-000000000001', 'ws-jc:test');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e1');
select throws_ok($$ select public.delete_test_document('d0000000-0000-4000-8000-000000000002') $$,
  'P0001', 'A credit note points at this invoice. Delete the credit note first.', 'credit notes first');
select throws_ok($$ select public.delete_test_document('e4000000-0000-4000-8000-000000000003') $$,
  'P0001', 'Records imported from Workshop Software can''t be deleted.', 'never imported records');
reset role;
insert into public.xero_settings (key, value) values ('cutover_date', '2026-12-01');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e1');
select throws_ok($$ select public.delete_test_document('e4000000-0000-4000-8000-000000000002') $$,
  'P0001', 'Deleting is switched off after go-live. Void it or issue a credit note instead.', 'off once the cutover date is set');
select ok(not has_function_privilege('anon', 'public.delete_test_document(uuid)', 'execute'), 'anon can''t call it');

select * from finish();
rollback;
