-- B4b: voiding and credit notes (migration …100745_void_and_credit_notes).
-- Runs against the seeded local DB (supabase db reset). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c2', 'pgtap-vc-advisor@example.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'pgtap-vc-mechanic@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000c2', 'Test VC Advisor', 'advisor'),
  ('00000000-0000-0000-0000-0000000000c3', 'Test VC Mechanic', 'mechanic');

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- An imported WS invoice (as the importer: postgres), to show it can't be voided here.
insert into public.invoices (id, imported_id, doc_type, invoice_number, job_card_number, customer_id,
                             subtotal, gst, total, balance_due, post_date)
values ('e2000000-0000-4000-8000-000000000009', 'WS-TEST-9', 'invoice', '40009', '40009',
        'c0000000-0000-4000-8000-000000000001', 100, 10, 110, 110, '2026-01-05');
update public.invoices set finalised_at = '2026-01-05 16:00+11' where id = 'e2000000-0000-4000-8000-000000000009';

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');  -- advisor
-- Three finalised invoices made in the app, $132 each (110 + 22).
insert into public.invoices (id, doc_type, customer_id) values
  ('e2000000-0000-4000-8000-00000000000a', 'invoice', 'c0000000-0000-4000-8000-000000000001'),
  ('e2000000-0000-4000-8000-00000000000b', 'invoice', 'c0000000-0000-4000-8000-000000000001'),
  ('e2000000-0000-4000-8000-00000000000c', 'invoice', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
select id, n, d, 1, amt, sub, gst, amt
from (values ('e2000000-0000-4000-8000-00000000000a'::uuid), ('e2000000-0000-4000-8000-00000000000b'), ('e2000000-0000-4000-8000-00000000000c')) i(id),
     (values (1, 'Labour', 110.00, 100.00, 10.00), (2, 'Wipers', 22.00, 20.00, 2.00)) l(n, d, amt, sub, gst);
update public.invoices set finalised_at = now()
 where id in ('e2000000-0000-4000-8000-00000000000a', 'e2000000-0000-4000-8000-00000000000b', 'e2000000-0000-4000-8000-00000000000c');

-- ---- Void --------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');  -- mechanic
select throws_ok($$ update public.invoices set voided = true, void_reason = 'oops' where id = 'e2000000-0000-4000-8000-00000000000a' $$,
  '42501', 'Only advisors and admins can void invoices.', 'a mechanic cannot void');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');  -- advisor
select throws_ok($$ update public.invoices set voided = true where id = 'e2000000-0000-4000-8000-00000000000a' $$,
  'P0001', 'Give a reason for voiding.', 'voiding needs a reason');
select throws_ok($$ update public.invoices set voided = true, void_reason = 'x' where id = 'e2000000-0000-4000-8000-000000000009' $$,
  'P0001', 'Invoices from Workshop Software are already in Xero. Use a credit note instead.', 'an imported invoice cannot be voided');
insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-00000000000b', 10, 'cash');
select throws_ok($$ update public.invoices set voided = true, void_reason = 'x' where id = 'e2000000-0000-4000-8000-00000000000b' $$,
  'P0001', 'This invoice has payments. Use a credit note instead.', 'an invoice with payments cannot be voided');
-- Open job card (seed JC-1004): voided instead of deleted, as in WS (migration …105243).
select throws_ok($$ update public.invoices set voided = true where id = 'd0000000-0000-4000-8000-000000000004' $$,
  'P0001', 'Give a reason for voiding.', 'voiding an open job card needs a reason too');
select lives_ok($$ update public.invoices set voided = true, void_reason = 'Customer cancelled' where id = 'd0000000-0000-4000-8000-000000000004' $$,
  'an advisor can void an open job card');
select is((select (voided_by, voided_at is not null, needs_xero_sync)::text from public.invoices where id = 'd0000000-0000-4000-8000-000000000004'),
  '(00000000-0000-0000-0000-0000000000c2,t,f)', 'voided open job card: who and when recorded, not for Xero');
select throws_ok($$ update public.invoices set description = 'changed' where id = 'd0000000-0000-4000-8000-000000000004' $$,
  'P0001', null, 'a voided job card cannot be edited');
select throws_ok($$ update public.invoices set voided = false where id = 'd0000000-0000-4000-8000-000000000004' $$,
  'P0001', null, 'a voided job card cannot be un-voided');
select throws_ok($$ insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
                    values ('d0000000-0000-4000-8000-000000000004', 1, 'x', 1, 11, 10, 1, 11) $$,
  'P0001', 'Lines on a finalised or voided document can''t be changed.', 'no lines on a voided job card');

select lives_ok($$ update public.invoices set voided = true, void_reason = '  Wrong customer  ' where id = 'e2000000-0000-4000-8000-00000000000a' $$,
  'an advisor can void a fresh unpaid invoice');
select is((select (balance_due, needs_xero_sync, voided_by, voided_at is not null)::text from public.invoices where id = 'e2000000-0000-4000-8000-00000000000a'),
  '(0.00,f,00000000-0000-0000-0000-0000000000c2,t)', 'voided: nothing owing, not sent to Xero, who and when recorded');
select is((select total from public.invoices where id = 'e2000000-0000-4000-8000-00000000000a'),
  132.00::numeric(12,2), 'a voided invoice keeps its total');
select throws_ok($$ update public.invoices set void_reason = 'changed' where id = 'e2000000-0000-4000-8000-00000000000a' $$,
  'P0001', null, 'the void reason is frozen');
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-00000000000a', 5, 'cash') $$,
  'P0001', null, 'no payments on a voided invoice');

-- ---- Credit notes ------------------------------------------------------------
-- C is unpaid ($132). A $22 credit takes $22 off what's owed.
insert into public.invoices (id, doc_type, credit_note_for_id, customer_id) values
  ('e2000000-0000-4000-8000-0000000000c1', 'credit_note', 'e2000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e2000000-0000-4000-8000-0000000000c1', 1, 'Wipers returned', 1, 22, 20, 2, 22);
select lives_ok($$ update public.invoices set finalised_at = now() where id = 'e2000000-0000-4000-8000-0000000000c1' $$,
  'an advisor can finalise a credit note');
select is((select (total, gst, balance_due, credit_applied, invoice_number is not null)::text from public.invoices where id = 'e2000000-0000-4000-8000-0000000000c1'),
  '(22.00,2.00,0.00,22.00,t)', 'credit note: positive amounts, numbered, all of it taken off the invoice');
select is((select balance_due from public.invoices where id = 'e2000000-0000-4000-8000-00000000000c'),
  110.00::numeric(12,2), 'the invoice now owes $22 less');

insert into public.invoices (id, doc_type, credit_note_for_id, customer_id) values
  ('e2000000-0000-4000-8000-0000000000c2', 'credit_note', 'e2000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e2000000-0000-4000-8000-0000000000c2', 1, 'Too much', 1, 121, 110, 11, 121);
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'e2000000-0000-4000-8000-0000000000c2' $$,
  'P0001', 'That credits more than the invoice total ($22.00 already credited).', 'credits cannot add up to more than the invoice');

-- C paid off ($110). A further $55 credit is then a refund owed on the credit note.
insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-00000000000c', 110, 'eftpos');
delete from public.invoice_lines where invoice_id = 'e2000000-0000-4000-8000-0000000000c2';
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e2000000-0000-4000-8000-0000000000c2', 1, 'Goodwill', 1, 55, 50, 5, 55);
select lives_ok($$ update public.invoices set finalised_at = now() where id = 'e2000000-0000-4000-8000-0000000000c2' $$,
  'a credit note on a paid invoice can be finalised');
select is((select (balance_due, credit_applied)::text from public.invoices where id = 'e2000000-0000-4000-8000-0000000000c2'),
  '(55.00,0.00)', 'nothing left to take off the invoice, so the $55 is a refund owed');
select is((select balance_due from public.invoices where id = 'e2000000-0000-4000-8000-00000000000c'),
  0.00::numeric(12,2), 'the paid invoice still owes nothing');
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-0000000000c2', 60, 'bank_transfer') $$,
  'P0001', 'That''s more than the refund owed.', 'cannot pay out more than the refund owed');
insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-0000000000c2', 55, 'bank_transfer');
select is((select balance_due from public.invoices where id = 'e2000000-0000-4000-8000-0000000000c2'),
  0.00::numeric(12,2), 'paying out the refund clears the credit note');

-- Refund cap on the invoice: $132 less $22 credited = $110 actually paid.
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-00000000000c', -111, 'eftpos') $$,
  'P0001', 'That refund is more than was paid.', 'refunds on an invoice are capped at what was paid, not its total');
select lives_ok($$ insert into public.payments (invoice_id, amount, method) values ('e2000000-0000-4000-8000-00000000000c', -110, 'eftpos') $$,
  'refunding exactly what was paid is fine');

insert into public.invoices (id, doc_type, credit_note_for_id, customer_id) values
  ('e2000000-0000-4000-8000-0000000000c3', 'credit_note', 'e2000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e2000000-0000-4000-8000-0000000000c3', 1, 'x', 1, 11, 10, 1, 11);
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'e2000000-0000-4000-8000-0000000000c3' $$,
  'P0001', 'A credit note must be for a finalised invoice that isn''t voided.', 'no credit note against a voided invoice');
select throws_ok($$ update public.invoices set voided = true, void_reason = 'x' where id = 'e2000000-0000-4000-8000-0000000000c1' $$,
  'P0001', 'Only an invoice can be voided. Issue a corrected credit note instead.', 'a credit note cannot be voided');
select throws_ok($$ update public.invoices set credit_applied = 0 where id = 'e2000000-0000-4000-8000-0000000000c1' $$,
  'P0001', null, 'credit_applied is frozen once finalised');

select * from finish();
rollback;
