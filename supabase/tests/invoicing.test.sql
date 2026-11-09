-- B4b invoicing: numbering, finalising and payments (migration …091804_invoicing).
-- Runs against the seeded local DB (supabase db reset). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'pgtap-inv-admin@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'pgtap-inv-advisor@example.test'),
  ('00000000-0000-0000-0000-0000000000b3', 'pgtap-inv-mechanic@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'Test Inv Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000b2', 'Test Inv Advisor', 'advisor'),
  ('00000000-0000-0000-0000-0000000000b3', 'Test Inv Mechanic', 'mechanic');

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- As the importer would (postgres): a finalised WS invoice numbered 50020, and an open WS
-- job card whose number 50020 clashes with that invoice number. Imported totals don't match their lines on purpose.
insert into public.invoices (id, doc_type, invoice_number, job_card_number, customer_id, price_includes_tax,
                             subtotal, gst, total, balance_due, post_date)
values ('e0000000-0000-4000-8000-000000000001', 'invoice', '50020', '50020',
        'c0000000-0000-4000-8000-000000000001', true, 900.00, 99.00, 999.00, 999.00, '2026-01-05');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e0000000-0000-4000-8000-000000000001', 1, 'Imported line', 1, 110, 100, 10, 110);
update public.invoices set finalised_at = '2026-01-05 16:00+11' where id = 'e0000000-0000-4000-8000-000000000001';
insert into public.invoices (id, doc_type, job_card_number, customer_id, price_includes_tax)
values ('e0000000-0000-4000-8000-000000000002', 'invoice', '50020', 'c0000000-0000-4000-8000-000000000002', true);
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e0000000-0000-4000-8000-000000000002', 1, 'Brake fluid flush', 1, 99, 90, 9, 99);

select is((select (total, gst, invoice_number)::text from public.invoices where id = 'e0000000-0000-4000-8000-000000000001'),
  '(999.00,99.00,50020)',
  'imported invoice keeps its stored totals and number (not recalculated)');

-- ---- Numbering --------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');  -- advisor
insert into public.invoices (id, doc_type, customer_id, vehicle_id, description)
values ('e0000000-0000-4000-8000-000000000003', 'invoice', 'c0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000001', 'pgtap new job');
select is((select job_card_number from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  '50021', 'a new job card takes the next number after the highest existing one');
insert into public.invoices (id, doc_type, customer_id, description)
values ('e0000000-0000-4000-8000-000000000004', 'quote', 'c0000000-0000-4000-8000-000000000001', 'pgtap quote');
select is((select job_card_number from public.invoices where id = 'e0000000-0000-4000-8000-000000000004'),
  '50022', 'quotes share the same number series');

insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e0000000-0000-4000-8000-000000000003', 1, 'Labour', 1, 110, 100.00, 10.00, 110.00),
       ('e0000000-0000-4000-8000-000000000003', 2, 'Wiper blades', 2, 11, 20.00, 2.00, 22.00);

-- ---- Finalising -------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b3');  -- mechanic
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'e0000000-0000-4000-8000-000000000003' $$,
  '42501', 'Only advisors and admins can finalise invoices.', 'a mechanic cannot finalise');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');  -- advisor
select lives_ok($$ update public.invoices set finalised_at = now(), total = 1, gst = 0, post_date = '2000-01-01',
                                          invoice_number = '1', balance_due = 0
                   where id = 'e0000000-0000-4000-8000-000000000003' $$,
  'an advisor can finalise a job card');
select is((select (subtotal, gst, total, balance_due)::text from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  '(120.00,12.00,132.00,132.00)',
  'totals are the sums of the stored lines; whatever the app sent is ignored');
select is((select invoice_number from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  '50021', 'the invoice keeps its job card number');
select is((select post_date from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  (now() at time zone 'Australia/Melbourne')::date, 'invoice date is today in Melbourne, not what the app sent');
select is((select (job_status, needs_xero_sync)::text from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  '(finalised,t)', 'status is finalised and it is queued for Xero');
select throws_ok($$ update public.invoices set total = 5 where id = 'e0000000-0000-4000-8000-000000000003' $$,
  'P0001', null, 'the new invoice is frozen once finalised');

select lives_ok($$ update public.invoices set finalised_at = now() where id = 'e0000000-0000-4000-8000-000000000002' $$,
  'an advisor can finalise an imported open job card');
select is((select invoice_number from public.invoices where id = 'e0000000-0000-4000-8000-000000000002'),
  '50023', 'a job card number already used as an invoice number gets the next number instead');

insert into public.invoices (id, doc_type, customer_id, description)
values ('e0000000-0000-4000-8000-000000000005', 'invoice', 'c0000000-0000-4000-8000-000000000001', 'no lines');
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'e0000000-0000-4000-8000-000000000005' $$,
  'P0001', 'Add at least one line before finalising.', 'a job card with no lines cannot be finalised');
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'd0000000-0000-4000-8000-000000000005' $$,
  'P0001', 'A quote can''t be finalised. Turn it into a job card first.', 'a quote cannot be finalised');
insert into public.invoices (id, doc_type, description) values ('e0000000-0000-4000-8000-000000000006', 'invoice', 'no customer');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e0000000-0000-4000-8000-000000000006', 1, 'Counter sale', 1, 11, 10, 1, 11);
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'e0000000-0000-4000-8000-000000000006' $$,
  'P0001', 'Add the customer before finalising.', 'a job card with no customer cannot be finalised');

-- ---- Payments ---------------------------------------------------------------
insert into public.payments (id, invoice_id, amount, method)
values ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 100.00, 'eftpos');
select is((select balance_due from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  32.00::numeric(12,2), 'a payment reduces the balance');
select is((select paid_on from public.payments where id = 'f0000000-0000-4000-8000-000000000001'),
  (now() at time zone 'Australia/Melbourne')::date, 'payment date defaults to today in Melbourne');
select throws_ok($$ insert into public.payments (invoice_id, amount, method)
                    values ('e0000000-0000-4000-8000-000000000003', 50, 'cash') $$,
  'P0001', 'That''s more than the balance owing.', 'cannot pay more than is owing');
select throws_ok($$ insert into public.payments (invoice_id, amount, method)
                    values ('d0000000-0000-4000-8000-000000000005', 10, 'cash') $$,
  'P0001', null, 'cannot take a payment on a quote (open job cards take deposits: deposits.test.sql)');
insert into public.payments (id, invoice_id, amount, method)
values ('f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000003', -40.00, 'eftpos');
select is((select balance_due from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  72.00::numeric(12,2), 'a refund (negative payment) raises the balance');
select throws_ok($$ insert into public.payments (invoice_id, amount, method)
                    values ('e0000000-0000-4000-8000-000000000003', -100, 'cash') $$,
  'P0001', 'That refund is more than was paid.', 'cannot refund more than was paid');
insert into public.payments (invoice_id, amount, method)
values ('e0000000-0000-4000-8000-000000000001', 200.00, 'bank_transfer');
select is((select balance_due from public.invoices where id = 'e0000000-0000-4000-8000-000000000001'),
  799.00::numeric(12,2), 'a payment on an imported invoice adjusts its stored balance');

select is_empty($$ delete from public.payments where id = 'f0000000-0000-4000-8000-000000000002' returning id $$,
  'an advisor cannot delete payments');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');  -- admin
delete from public.payments where id = 'f0000000-0000-4000-8000-000000000002';
delete from public.payments where id = 'f0000000-0000-4000-8000-000000000001';
select is((select balance_due from public.invoices where id = 'e0000000-0000-4000-8000-000000000003'),
  132.00::numeric(12,2), 'deleting payments puts the balance back');

select * from finish();
rollback;
