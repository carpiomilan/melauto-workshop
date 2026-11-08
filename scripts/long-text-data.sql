-- Layout stress data: fake records with the longest realistic values (and unbroken
-- strings), to catch text pushing the UI out. LOCAL ONLY, on top of the fake seed:
--   docker exec -i supabase_db_workshop_software psql -U postgres -d postgres < scripts/long-text-data.sql
-- Then visit every page at desktop and phone width (see AGENTS.md, layout checks).
-- Never run against live.
begin;

insert into public.customers (id, customer_type, first_name, last_name, company_name, email, mobile, phone,
                              address1, suburb, state, postcode, notes)
values ('f1000000-0000-4000-8000-000000000001', 'company', 'Maximiliana-Theodora', 'Vanderbilt-Featherstonehaugh',
        'Northern Suburbs Mobile Mechanical & Auto Electrical Services Pty Ltd ATF The Featherstonehaugh Family Trust',
        'accounts.payable.department.northernsuburbsmobilemechanical@verylongcompanydomainname-example.test',
        '0400 000 999', '03 9000 0999',
        'Unit 1234, Level 56, The Very Long Industrial Business Park Building, 7890 Boundary Road',
        'Truganina North Industrial Estate', 'VIC', '3029',
        'Prefers SMS. Fleet of eleven vehicles; always ask for the purchase order number before starting work; call the fleet manager first, never the front desk. NOSPACESINTHISBITOFTHENOTEATALLTOCHECKWRAPPINGWORKSPROPERLYEVERYWHERE');

insert into public.vehicles (id, customer_id, rego, rego_state, vin, make, model, year, colour, odometer, next_service, next_service_km, notes)
values ('f1000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-000000000001', 'LONGREG001', 'VIC',
        'WVWZZZ3CZWE123456789', 'Mercedes-Benz Commercial Vehicles', 'Sprinter 519 CDI High Roof Long Wheelbase Cab Chassis 4x4',
        2024, 'Obsidian Black Metallic with Graphite Grey Stripes', 1234567,
        (now() at time zone 'Australia/Melbourne')::date + 7, 1250000,
        'Aftermarket bull bar, roof racks, dual battery system and a ladder rack that clears 2.7 m. ALSONOSPACESHERETOCHECKTHATLONGUNBROKENSTRINGSWRAPANDDONOTPUSHOUTTHEPAGE');

insert into public.products (id, item_code, description, product_type, retail_price, gst_free)
values ('f1000000-0000-4000-8000-000000000003', 'PENRITE-ENVIRO-PLUS-0W16-HYBRID-5L',
        'PENRITE ENVIRO+ HYBRID 0W-16 FULLY SYNTHETIC ENGINE OIL FOR LATE MODEL HYBRID AND START-STOP VEHICLES (5 LITRE)',
        'consumable', 110.00, false);

insert into public.bookings (id, starts_at, ends_at, customer_id, vehicle_id, title, notes)
values ('f1000000-0000-4000-8000-000000000004',
        ((now() at time zone 'Australia/Melbourne')::date + time '13:00') at time zone 'Australia/Melbourne',
        ((now() at time zone 'Australia/Melbourne')::date + time '13:30') at time zone 'Australia/Melbourne',
        'f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000002',
        '120,000 km logbook service + diagnose intermittent ABS and traction control warning lights + replace rear brake pads and rotors',
        'Customer will wait. Courtesy car not needed. LOANERNOTREQUIREDCUSTOMERWILLWAITINTHEWAITINGROOMWITHTHELAPTOP');

-- An open job card and a finalised invoice, both with long lines.
insert into public.invoices (id, doc_type, job_card_number, customer_id, vehicle_id, description, job_card_notes, odometer, price_includes_tax)
values ('f1000000-0000-4000-8000-000000000005', 'invoice', '9001', 'f1000000-0000-4000-8000-000000000001',
        'f1000000-0000-4000-8000-000000000002',
        '120,000 km logbook service + diagnose intermittent ABS and traction control warning lights + replace rear brake pads and rotors',
        'Technician notes: ABSSENSORREARLEFTINTERMITTENTCHECKWIRINGHARNESSNEARTHESUBFRAMEMOUNTINGPOINTBEFOREREPLACINGTHESENSOR', 1234567, true),
       ('f1000000-0000-4000-8000-000000000006', 'invoice', '9002', 'f1000000-0000-4000-8000-000000000001',
        'f1000000-0000-4000-8000-000000000002', 'Previous visit with a long description that goes on and on about the work done', null, 1200000, true);
update public.bookings set invoice_id = 'f1000000-0000-4000-8000-000000000005' where id = 'f1000000-0000-4000-8000-000000000004';

insert into public.invoice_lines (invoice_id, line_no, product_id, line_type, item_code, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
select inv, n, 'f1000000-0000-4000-8000-000000000003', 'consumable', 'PENRITE-ENVIRO-PLUS-0W16-HYBRID-5L',
       'PENRITE ENVIRO+ HYBRID 0W-16 FULLY SYNTHETIC ENGINE OIL FOR LATE MODEL HYBRID AND START-STOP VEHICLES (5 LITRE)',
       12.5, 110.00, 1250.00, 125.00, 1375.00
from (values ('f1000000-0000-4000-8000-000000000005'::uuid, 1), ('f1000000-0000-4000-8000-000000000006'::uuid, 1)) v(inv, n);
insert into public.invoice_lines (invoice_id, line_no, line_type, item_code, description, quantity, unit_price, line_subtotal, line_gst, line_amount)
select inv, 2, 'labour', 'LABOUR-DIAGNOSTIC-ADVANCED',
       'DIAGNOSTICLABOURFORINTERMITTENTFAULTSINCLUDINGROADTESTANDSCANTOOLDATALOGGINGWITHOUTANYSPACES',
       2.25, 1543.21, 3156.75, 315.68, 3472.43
from (values ('f1000000-0000-4000-8000-000000000005'::uuid), ('f1000000-0000-4000-8000-000000000006'::uuid)) v(inv);

update public.invoices set invoice_number = '9002', post_date = (now() at time zone 'Australia/Melbourne')::date - 30,
       subtotal = 4406.75, gst = 440.68, total = 4847.43, balance_due = 4847.43
 where id = 'f1000000-0000-4000-8000-000000000006';
update public.invoices set finalised_at = now() - interval '30 days' where id = 'f1000000-0000-4000-8000-000000000006';
insert into public.payments (invoice_id, amount, method, reference)
values ('f1000000-0000-4000-8000-000000000006', 1000.00, 'bank_transfer', 'EFT-REF-NORTHERNSUBURBSMOBILEMECH-PO-2026-000123456789');

-- A long mechanic name (diary column, dashboard), if local test staff exist.
update public.staff set full_name = 'Alexandros-Konstantinos Papadopoulos-Whitfield'
 where id = (select id from public.staff where role = 'mechanic' order by full_name limit 1);
update public.bookings set staff_id = (select id from public.staff where full_name like 'Alexandros%')
 where id = 'f1000000-0000-4000-8000-000000000004';

commit;
