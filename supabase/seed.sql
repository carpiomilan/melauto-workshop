-- FAKE seed data for local development and prototyping (B2/B3). Every name, phone,
-- email, rego and VIN here is invented. Never put real customer data in this file.
-- Runs on `supabase db reset`. Staff/mechanics aren't seeded (they need auth users),
-- so bookings start unassigned.

-- Everything here belongs to the Truganina branch (…20261110000000_branches).
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', false);

insert into public.customers (id, customer_type, first_name, last_name, company_name, phone, mobile, email,
                              address1, suburb, state, postcode, preferred_contact, cash_or_account, notes)
values
  ('c0000000-0000-4000-8000-000000000001', 'individual', 'Jordan', 'Testperson', null, '03 9000 0001', '0400 000 001', 'jordan@example.test', '1 Sample St', 'Truganina', 'VIC', '3029', 'sms', 'cash', null),
  ('c0000000-0000-4000-8000-000000000002', 'individual', 'Priya', 'Placeholder', null, null, '0400 000 002', 'priya@example.test', '22 Demo Rd', 'Tarneit', 'VIC', '3029', 'email', 'cash', 'Prefers morning drop-offs'),
  ('c0000000-0000-4000-8000-000000000003', 'company', null, null, 'Fake Fleet Pty Ltd', '03 9000 0003', null, 'accounts@fakefleet.example.test', '3 Industrial Way', 'Laverton North', 'VIC', '3026', 'email', 'account', '30-day account'),
  ('c0000000-0000-4000-8000-000000000004', 'individual', 'Sam', 'Sampleton', null, null, '0400 000 004', null, '4 Example Ave', 'Melton', 'VIC', '3337', 'sms', 'cash', null),
  ('c0000000-0000-4000-8000-000000000005', 'individual', 'Alex', 'Dummy', null, '03 9000 0005', '0400 000 005', 'alex@example.test', '5 Mock Ln', 'Point Cook', 'VIC', '3030', 'none', 'cash', 'Opted out of reminders'),
  ('c0000000-0000-4000-8000-000000000006', 'company', null, null, 'Imaginary Plumbing', null, '0400 000 006', 'office@imaginary.example.test', '6 Pretend Pde', 'Werribee', 'VIC', '3030', 'sms', 'account', null);

insert into public.customer_contacts (customer_id, sort_order, first_name, last_name, phone, email, position)
values ('c0000000-0000-4000-8000-000000000003', 0, 'Casey', 'Fleetmanager', '0400 000 031', 'casey@fakefleet.example.test', 'Fleet manager');

insert into public.vehicles (id, customer_id, vin, rego, rego_state, make, model, year, body_type, colour, transmission,
                             fuel_type, odometer, last_service, next_service, service_interval, rego_renewal_date)
values
  ('a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'TESTVIN0000000001', 'FAK001', 'VIC', 'Toyota', 'Corolla', 2018, 'Hatch', 'White', 'Automatic', 'Petrol', 84210, (now() at time zone 'Australia/Melbourne')::date - 170, (now() at time zone 'Australia/Melbourne')::date + 12, 6, (now() at time zone 'Australia/Melbourne')::date + 90),
  ('a0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', 'TESTVIN0000000002', 'FAK002', 'VIC', 'Mazda', 'CX-5', 2020, 'Wagon', 'Grey', 'Automatic', 'Petrol', 51200, (now() at time zone 'Australia/Melbourne')::date - 60, (now() at time zone 'Australia/Melbourne')::date + 120, 6, (now() at time zone 'Australia/Melbourne')::date + 200),
  ('a0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000003', 'TESTVIN0000000003', 'FLEET1', 'VIC', 'Toyota', 'HiLux', 2019, 'Ute', 'White', 'Manual', 'Diesel', 162300, (now() at time zone 'Australia/Melbourne')::date - 95, (now() at time zone 'Australia/Melbourne')::date - 5, 3, (now() at time zone 'Australia/Melbourne')::date + 30),
  ('a0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000003', 'TESTVIN0000000004', 'FLEET2', 'VIC', 'Isuzu', 'D-Max', 2021, 'Ute', 'Silver', 'Automatic', 'Diesel', 98750, (now() at time zone 'Australia/Melbourne')::date - 40, (now() at time zone 'Australia/Melbourne')::date + 50, 3, (now() at time zone 'Australia/Melbourne')::date + 150),
  ('a0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000004', null, 'FAK005', 'VIC', 'Holden', 'Commodore', 2012, 'Sedan', 'Red', 'Automatic', 'Petrol', 210400, (now() at time zone 'Australia/Melbourne')::date - 400, (now() at time zone 'Australia/Melbourne')::date - 35, 12, (now() at time zone 'Australia/Melbourne')::date + 20),
  ('a0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000005', 'TESTVIN0000000006', 'FAK006', 'VIC', 'Hyundai', 'i30', 2016, 'Hatch', 'Blue', 'Automatic', 'Petrol', 120900, (now() at time zone 'Australia/Melbourne')::date - 200, (now() at time zone 'Australia/Melbourne')::date + 5, 12, (now() at time zone 'Australia/Melbourne')::date + 300),
  ('a0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000006', 'TESTVIN0000000007', 'OLDPLT', 'VIC', 'Ford', 'Ranger', 2017, 'Ute', 'Black', 'Automatic', 'Diesel', 175000, (now() at time zone 'Australia/Melbourne')::date - 120, (now() at time zone 'Australia/Melbourne')::date + 60, 6, (now() at time zone 'Australia/Melbourne')::date + 60);

-- Rego change: Imaginary Plumbing put personalised plates on the Ranger. OLDPLT lands in
-- vehicle_rego_history via the trigger, so a search for the old plate still finds it.
update public.vehicles set rego = 'PLUMB1' where id = 'a0000000-0000-4000-8000-000000000007';

insert into public.products (id, item_code, description, product_type, retail_price, cost, default_labour_qty, gst_free)
values  -- retail prices include GST, like the shop's
  ('b0000000-0000-4000-8000-000000000001', 'LAB', 'Labour', 'labour', 154.00, 0, 1.00, false),
  ('b0000000-0000-4000-8000-000000000002', 'LOGBOOK', 'Logbook service labour', 'labour', 154.00, 0, 1.50, false),
  ('b0000000-0000-4000-8000-000000000003', 'OIL-5W30', 'Engine oil 5W-30 (per litre)', 'consumable', 15.40, 6.5000, null, false),
  ('b0000000-0000-4000-8000-000000000004', 'OF-TEST1', 'Oil filter', 'part', 24.20, 9.2500, null, false),
  ('b0000000-0000-4000-8000-000000000005', 'AF-TEST1', 'Air filter', 'part', 41.80, 16.0000, null, false),
  ('b0000000-0000-4000-8000-000000000006', 'BP-FRONT', 'Front brake pads (set)', 'part', 104.50, 41.0000, null, false),
  ('b0000000-0000-4000-8000-000000000007', 'TYRE-265', 'Tyre 265/65R17', 'tyre', 269.50, 160.0000, null, false),
  ('b0000000-0000-4000-8000-000000000008', 'SUBLET-AC', 'Air-con regas (sublet)', 'sublet', 198.00, 120.0000, null, false);

-- Invoices: GST-inclusive prices (as the shop prices); each line stores its ex-GST
-- subtotal and GST; invoice totals are stored, never derived later. balance_due starts at
-- the total; the payments below bring it down (payments trigger).
-- Finalised ones: header first, then lines, then finalise (the guard requires that order).
insert into public.invoices (id, doc_type, invoice_number, job_card_number, customer_id, vehicle_id, job_status,
                             post_date, odometer, description, price_includes_tax, subtotal, gst, total, balance_due)
values
  ('d0000000-0000-4000-8000-000000000001', 'invoice', 'TEST-1001', 'JC-1001', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'finalised', (now() at time zone 'Australia/Melbourne')::date - 170, 79800, 'Logbook service', true, 302.00, 30.20, 332.20, 332.20),
  ('d0000000-0000-4000-8000-000000000002', 'invoice', 'TEST-1002', 'JC-1002', 'c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', 'finalised', (now() at time zone 'Australia/Melbourne')::date - 95, 158100, 'Service + front pads', true, 515.00, 51.50, 566.50, 566.50),
  ('d0000000-0000-4000-8000-000000000003', 'invoice', 'TEST-1003', 'JC-1003', 'c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'finalised', (now() at time zone 'Australia/Melbourne')::date - 60, 48900, 'Air-con regas', true, 180.00, 18.00, 198.00, 198.00);

insert into public.invoice_lines (invoice_id, line_no, product_id, line_type, item_code, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values
  ('d0000000-0000-4000-8000-000000000001', 1, 'b0000000-0000-4000-8000-000000000002', 'labour', 'LOGBOOK', 'Logbook service labour', 1.50, 154.00, 210.00, 21.00, 231.00),
  ('d0000000-0000-4000-8000-000000000001', 2, 'b0000000-0000-4000-8000-000000000003', 'consumable', 'OIL-5W30', 'Engine oil 5W-30 (per litre)', 5.00, 15.40, 70.00, 7.00, 77.00),
  ('d0000000-0000-4000-8000-000000000001', 3, 'b0000000-0000-4000-8000-000000000004', 'part', 'OF-TEST1', 'Oil filter', 1.00, 24.20, 22.00, 2.20, 24.20),
  ('d0000000-0000-4000-8000-000000000002', 1, 'b0000000-0000-4000-8000-000000000002', 'labour', 'LOGBOOK', 'Logbook service labour', 1.50, 154.00, 210.00, 21.00, 231.00),
  ('d0000000-0000-4000-8000-000000000002', 2, 'b0000000-0000-4000-8000-000000000001', 'labour', 'LAB', 'Fit front brake pads', 1.00, 154.00, 140.00, 14.00, 154.00),
  ('d0000000-0000-4000-8000-000000000002', 3, 'b0000000-0000-4000-8000-000000000006', 'part', 'BP-FRONT', 'Front brake pads (set)', 1.00, 104.50, 95.00, 9.50, 104.50),
  ('d0000000-0000-4000-8000-000000000002', 4, 'b0000000-0000-4000-8000-000000000003', 'consumable', 'OIL-5W30', 'Engine oil 5W-30 (per litre)', 5.00, 15.40, 70.00, 7.00, 77.00),
  ('d0000000-0000-4000-8000-000000000003', 1, 'b0000000-0000-4000-8000-000000000008', 'sublet', 'SUBLET-AC', 'Air-con regas (sublet)', 1.00, 198.00, 180.00, 18.00, 198.00);

update public.invoices set finalised_at = (post_date + time '16:30') at time zone 'Australia/Melbourne'
where id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003');

insert into public.payments (invoice_id, paid_on, amount, method, reference)
values
  ('d0000000-0000-4000-8000-000000000001', (now() at time zone 'Australia/Melbourne')::date - 170, 332.20, 'eftpos', null),
  ('d0000000-0000-4000-8000-000000000003', (now() at time zone 'Australia/Melbourne')::date - 60, 198.00, 'card', null);
  -- TEST-1002 is on account and still owing (balance_due 566.50).

-- Open job cards (not finalised, so still editable).
insert into public.invoices (id, doc_type, job_card_number, customer_id, vehicle_id, job_status, odometer, description, price_includes_tax)
values
  ('d0000000-0000-4000-8000-000000000004', 'invoice', 'JC-1004', 'c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000005', 'booked', 210400, 'Service overdue; check brakes', true),
  ('d0000000-0000-4000-8000-000000000005', 'quote', 'JC-1005', 'c0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000007', 'waiting_approval', 175000, 'Quote: 2 tyres', true);

insert into public.invoice_lines (invoice_id, line_no, product_id, line_type, item_code, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
values
  ('d0000000-0000-4000-8000-000000000005', 1, 'b0000000-0000-4000-8000-000000000007', 'tyre', 'TYRE-265', 'Tyre 265/65R17', 2.00, 269.50, 490.00, 49.00, 539.00),
  ('d0000000-0000-4000-8000-000000000005', 2, 'b0000000-0000-4000-8000-000000000001', 'labour', 'LAB', 'Fit and balance', 0.50, 154.00, 70.00, 7.00, 77.00);

-- This week's diary (Melbourne time), all unassigned until mechanics have staff rows.
insert into public.bookings (starts_at, ends_at, customer_id, vehicle_id, invoice_id, title, notes)
values
  (((now() at time zone 'Australia/Melbourne')::date + time '08:00') at time zone 'Australia/Melbourne', ((now() at time zone 'Australia/Melbourne')::date + time '10:00') at time zone 'Australia/Melbourne', 'c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000004', 'FAK005 service + brakes', null),
  (((now() at time zone 'Australia/Melbourne')::date + time '10:30') at time zone 'Australia/Melbourne', ((now() at time zone 'Australia/Melbourne')::date + time '12:00') at time zone 'Australia/Melbourne', 'c0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000005', 'PLUMB1 tyres (if approved)', 'Customer to confirm quote'),
  (((now() at time zone 'Australia/Melbourne')::date + 1 + time '08:30') at time zone 'Australia/Melbourne', ((now() at time zone 'Australia/Melbourne')::date + 1 + time '11:00') at time zone 'Australia/Melbourne', 'c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', null, 'FLEET1 service (overdue)', 'Fleet account'),
  (((now() at time zone 'Australia/Melbourne')::date + 2 + time '09:00') at time zone 'Australia/Melbourne', ((now() at time zone 'Australia/Melbourne')::date + 2 + time '10:30') at time zone 'Australia/Melbourne', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', null, 'FAK001 logbook service', null),
  (((now() at time zone 'Australia/Melbourne')::date + 3 + time '13:00') at time zone 'Australia/Melbourne', ((now() at time zone 'Australia/Melbourne')::date + 3 + time '14:00') at time zone 'Australia/Melbourne', 'c0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000006', null, 'FAK006 check noise', 'Rattle from rear');
