-- Deposits on open job cards, and turning a quote into a job card (migration …110851_deposits).
-- Runs against the seeded local DB (supabase db reset). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d2', 'pgtap-dep-advisor@example.test'),
  ('00000000-0000-0000-0000-0000000000d3', 'pgtap-dep-mechanic@example.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000d2', 'Test Dep Advisor', 'advisor'),
  ('00000000-0000-0000-0000-0000000000d3', 'Test Dep Mechanic', 'mechanic');

insert into public.staff_locations (staff_id, location_id) select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff on conflict do nothing;

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2');  -- advisor
insert into public.invoices (id, doc_type, customer_id) values
  ('e3000000-0000-4000-8000-000000000001', 'invoice', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e3000000-0000-4000-8000-000000000001', 1, 'Brake job', 1, 132, 120, 12, 132);

select lives_ok($$ insert into public.payments (invoice_id, amount, method) values ('e3000000-0000-4000-8000-000000000001', 50, 'eftpos') $$,
  'an advisor can take a deposit on an open job card');
select is((select balance_due from public.invoices where id = 'e3000000-0000-4000-8000-000000000001'),
  0.00::numeric(12,2), 'a deposit leaves an open job card''s balance alone (no total yet)');
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('e3000000-0000-4000-8000-000000000001', -60, 'eftpos') $$,
  'P0001', 'That refund is more than the deposits paid.', 'cannot refund more than was deposited');
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('d0000000-0000-4000-8000-000000000005', 20, 'cash') $$,
  'P0001', 'Deposits can only be taken on an open job card that isn''t voided.', 'no deposits on a quote');
select throws_ok($$ update public.invoices set voided = true, void_reason = 'cancelled' where id = 'e3000000-0000-4000-8000-000000000001' $$,
  'P0001', 'This job card holds a deposit. Refund it first, then void.', 'cannot void a job card holding a deposit');

select lives_ok($$ update public.invoices set finalised_at = now() where id = 'e3000000-0000-4000-8000-000000000001' $$,
  'a job card with a deposit can be finalised');
select is((select (total, balance_due)::text from public.invoices where id = 'e3000000-0000-4000-8000-000000000001'),
  '(132.00,82.00)', 'the invoice owes its total less the deposit');
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('e3000000-0000-4000-8000-000000000001', 83, 'cash') $$,
  'P0001', 'That''s more than the balance owing.', 'cannot then pay more than what''s left');
select throws_ok($$ insert into public.payments (invoice_id, amount, method) values ('e3000000-0000-4000-8000-000000000001', -51, 'cash') $$,
  'P0001', 'That refund is more than was paid.', 'the deposit counts as paid when refunding later');

-- Deposit bigger than the final total.
insert into public.invoices (id, doc_type, customer_id) values
  ('e3000000-0000-4000-8000-000000000002', 'invoice', 'c0000000-0000-4000-8000-000000000001');
insert into public.invoice_lines (invoice_id, line_no, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values ('e3000000-0000-4000-8000-000000000002', 1, 'Wipers', 1, 22, 20, 2, 22);
insert into public.payments (invoice_id, amount, method) values ('e3000000-0000-4000-8000-000000000002', 50, 'cash');
select throws_ok($$ update public.invoices set finalised_at = now() where id = 'e3000000-0000-4000-8000-000000000002' $$,
  'P0001', 'Deposits ($50.00) are more than the total ($22.00). Refund the difference first.', 'deposits cannot exceed the total');
insert into public.payments (invoice_id, amount, method) values ('e3000000-0000-4000-8000-000000000002', -28, 'cash');
select lives_ok($$ update public.invoices set finalised_at = now() where id = 'e3000000-0000-4000-8000-000000000002' $$,
  'after refunding the difference it finalises');
select is((select balance_due from public.invoices where id = 'e3000000-0000-4000-8000-000000000002'),
  0.00::numeric(12,2), 'fully covered by the deposit');

-- Quote → job card (seed JC-1005), by a mechanic: allowed, then it takes deposits and can be finalised.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d3');  -- mechanic
select lives_ok($$ update public.invoices set doc_type = 'invoice', job_status = 'booked' where id = 'd0000000-0000-4000-8000-000000000005' $$,
  'any staff can turn a quote into a job card');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2');  -- advisor
select lives_ok($$ update public.invoices set finalised_at = now() where id = 'd0000000-0000-4000-8000-000000000005' $$,
  'the converted quote can be finalised with its lines');

select * from finish();
rollback;
