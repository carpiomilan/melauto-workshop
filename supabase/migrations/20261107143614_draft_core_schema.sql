-- B2: DRAFT core schema. Customers, vehicles, products, invoices (= jobs), lines,
-- payments, bookings.
--
-- DRAFT: built from the vendor's import schema (docs/ws-analysis.md appendix) before
-- the real export arrived. Expect changes once the export is profiled. Don't call it
-- final until then.
--
-- Rules carried from AGENTS.md:
--   * Stored money is carried verbatim, never recomputed (no generated totals).
--   * Vehicles keyed on VIN, searched by rego, rego history kept automatically.
--   * Finalised invoices can't be edited or deleted: void or credit-note instead.
--   * Fail-closed grants: revoke from anon/authenticated, grant only what's needed.
-- Skipped on purpose: suppliers, stock control, bundles (not used / unverified) and
-- marine, trailer, multi-engine and vehicle-sales fields.

-- ---------------------------------------------------------------------------
-- Shared trigger helpers
-- ---------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,                      -- WS id, for re-runnable imports
  customer_type text not null default 'individual'
    check (customer_type in ('individual', 'company')),
  first_name text,
  last_name text,
  company_name text,
  address1 text,
  address2 text,
  suburb text,
  state text check (state in ('NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT')),
  postcode text,
  postal_address1 text,
  postal_address2 text,
  postal_suburb text,
  postal_state text check (postal_state in ('NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT')),
  postal_postcode text,
  phone text,
  mobile text,
  email text,
  -- Digits only, so "0412 345 678" and "0412345678" both match at the counter.
  phone_digits text generated always as (nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '')) stored,
  mobile_digits text generated always as (nullif(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), '')) stored,
  preferred_contact text not null default 'sms'
    check (preferred_contact in ('email', 'sms', 'document', 'none')),  -- none = opted out
  cash_or_account text not null default 'cash' check (cash_or_account in ('cash', 'account')),
  payment_terms text,
  abn text,
  tax_free boolean not null default false,
  price_level smallint not null default 1 check (price_level between 1 and 4),
  discount_percent numeric(5, 2) check (discount_percent between 0 and 100),
  source text,
  notes text,
  archived boolean not null default false,
  xero_contact_id text unique,                  -- carried from WS; matches existing Xero contacts
  xero_sync_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (coalesce(trim(company_name), '') <> '' or coalesce(trim(first_name), '') <> '' or coalesce(trim(last_name), '') <> '')
);

create index customers_phone_digits_idx on public.customers (phone_digits);
create index customers_mobile_digits_idx on public.customers (mobile_digits);
create trigger customers_updated_at before update on public.customers
  for each row execute function private.set_updated_at();

-- WS allows up to 3 extra contacts per customer.
create table public.customer_contacts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  sort_order smallint not null default 0,
  first_name text,
  last_name text,
  phone text,
  email text,
  position text,
  created_at timestamptz not null default now()
);

create index customer_contacts_customer_id_idx on public.customer_contacts (customer_id);

-- ---------------------------------------------------------------------------
-- Vehicles
-- ---------------------------------------------------------------------------

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,
  customer_id uuid references public.customers (id) on delete set null,  -- current owner
  vin text unique check (vin <> ''),            -- stable key when known; imports store blanks as null
  rego text check (length(rego) <= 10),         -- what staff type; old values go to vehicle_rego_history
  rego_state text check (rego_state in ('NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT')),
  make text,
  model text,
  model_code text,
  series text,
  year smallint check (year between 1900 and 2100),
  build_date date,                              -- WS gives mm/yyyy; stored as the 1st of the month
  body_type text,
  colour text,
  transmission text,
  drive_type text,
  fuel_type text,
  cylinders smallint,
  litres numeric(4, 1),
  engine_number text,
  engine_code text,
  odometer integer check (odometer >= 0),
  last_in_date date,
  last_service date,
  next_service date,                            -- service reminders run off this; verify in the export
  service_interval smallint,                    -- WS units unconfirmed (likely months); check the export
  service_reminder_sent_at timestamptz,
  rego_renewal_date date,
  radio_pin text,
  key_code text,
  tyre_size text,
  fleet_code text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index vehicles_customer_id_idx on public.vehicles (customer_id);
create index vehicles_rego_idx on public.vehicles (upper(rego));
create trigger vehicles_updated_at before update on public.vehicles
  for each row execute function private.set_updated_at();

-- Every rego a vehicle used to have. Written only by the trigger below, so it can't be
-- skipped and staff can't edit it.
create table public.vehicle_rego_history (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  rego text not null,
  rego_state text,
  replaced_at timestamptz not null default now(),
  replaced_by uuid                              -- auth user who changed it (null for imports/admin SQL)
);

create index vehicle_rego_history_vehicle_id_idx on public.vehicle_rego_history (vehicle_id);
create index vehicle_rego_history_rego_idx on public.vehicle_rego_history (upper(rego));

-- security definer so the history row is written even though staff can't insert into the table.
create function private.record_rego_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.rego is not null
     and (new.rego is distinct from old.rego or new.rego_state is distinct from old.rego_state) then
    insert into public.vehicle_rego_history (vehicle_id, rego, rego_state, replaced_by)
    values (old.id, old.rego, old.rego_state, auth.uid());
  end if;
  return new;
end
$$;

create trigger vehicles_record_rego_change after update of rego, rego_state on public.vehicles
  for each row execute function private.record_rego_change();

-- ---------------------------------------------------------------------------
-- Products (labour is a product, as in WS)
-- ---------------------------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,
  item_code text not null unique,
  description text,
  description2 text,
  brand text,
  product_type text not null
    check (product_type in ('part', 'labour', 'consumable', 'accessory', 'tyre', 'sublet')),
  retail_price numeric(12, 2),                  -- tax treatment per WS settings; confirm in the export
  price2 numeric(12, 2),
  price3 numeric(12, 2),
  price4 numeric(12, 2),
  cost numeric(12, 4),                          -- excl. GST, 4dp like WS
  gst_free boolean not null default false,
  default_labour_qty numeric(8, 2),
  qty_on_hand numeric(10, 2),                   -- informational only; stock control not built
  location text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger products_updated_at before update on public.products
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Invoices. As in WS, a job card IS an invoice that isn't finalised yet.
-- ---------------------------------------------------------------------------

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,
  doc_type text not null default 'invoice' check (doc_type in ('quote', 'invoice', 'credit_note')),
  invoice_number text unique,
  job_card_number text,
  credit_note_for_id uuid references public.invoices (id),
  customer_id uuid references public.customers (id),
  vehicle_id uuid references public.vehicles (id),
  job_status text not null default 'booked' check (job_status in (
    'booked', 'in_progress', 'waiting_parts', 'complete', 'customer_notified',
    'awaiting_finalise', 'finalised', 'inspection', 'waiting_approval')),  -- WS's 9; likely trimmed after floor feedback
  assigned_staff_id uuid references public.staff (id) on delete set null,  -- service adviser
  post_date date,                               -- invoice date
  odometer integer check (odometer >= 0),       -- per visit, so this is the odometer history
  description text,
  notes text,
  job_card_notes text,
  customer_order_number text,
  follow_up_date date,
  follow_up_comment text,
  is_internal boolean not null default false,
  -- Stored money. Carried verbatim on import; new invoices compute and store once (B4b).
  price_includes_tax boolean not null default true,
  subtotal numeric(12, 2) not null default 0,
  gst numeric(12, 2) not null default 0,
  rounding numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  balance_due numeric(12, 2) not null default 0,
  finalised_at timestamptz,                     -- set = locked (see guard below)
  voided boolean not null default false,
  -- Xero. Anything with xero_invoice_id, or dated before cutover, is never pushed again.
  xero_invoice_id text unique,
  xero_sync_status text,
  needs_xero_sync boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (doc_type <> 'credit_note' or credit_note_for_id is not null)
);

create index invoices_customer_id_idx on public.invoices (customer_id);
create index invoices_vehicle_id_idx on public.invoices (vehicle_id);
create index invoices_assigned_staff_id_idx on public.invoices (assigned_staff_id);
create index invoices_credit_note_for_id_idx on public.invoices (credit_note_for_id);
create index invoices_post_date_idx on public.invoices (post_date desc);
create trigger invoices_updated_at before update on public.invoices
  for each row execute function private.set_updated_at();

-- Once finalised, an invoice's money, parties, number and date are frozen and it can't
-- be deleted. Still allowed: voiding (one way), payments changing balance_due, Xero
-- sync fields, notes and follow-ups. Imports: insert the header unfinalised, add lines,
-- then set finalised_at.
create function private.guard_finalised_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.finalised_at is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Invoice % is finalised and can''t be deleted. Void it or issue a credit note.',
      coalesce(old.invoice_number, old.id::text);
  end if;
  if (new.doc_type, new.invoice_number, new.credit_note_for_id, new.customer_id, new.vehicle_id,
      new.post_date, new.price_includes_tax, new.subtotal, new.gst, new.rounding, new.total,
      new.finalised_at, new.imported_id)
     is distinct from
     (old.doc_type, old.invoice_number, old.credit_note_for_id, old.customer_id, old.vehicle_id,
      old.post_date, old.price_includes_tax, old.subtotal, old.gst, old.rounding, old.total,
      old.finalised_at, old.imported_id)
     or (old.voided and not new.voided) then
    raise exception 'Invoice % is finalised and can''t be changed. Void it or issue a credit note.',
      coalesce(old.invoice_number, old.id::text);
  end if;
  return new;
end
$$;

create trigger invoices_guard_finalised before update or delete on public.invoices
  for each row execute function private.guard_finalised_invoice();

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  line_no integer not null,
  product_id uuid references public.products (id) on delete set null,
  line_type text check (line_type in ('part', 'labour', 'consumable', 'accessory', 'tyre', 'sublet', 'freight')),
  item_code text,                               -- verbatim, even if the product is later renamed
  description text,
  description2 text,
  quantity numeric(10, 2) not null default 1,
  unit_price numeric(12, 2) not null default 0,
  unit_gst numeric(12, 2) not null default 0,
  line_amount numeric(12, 2) not null default 0,  -- stored, not recomputed
  line_cost numeric(12, 4),
  comment text,
  job_card_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (invoice_id, line_no)
);

create index invoice_lines_product_id_idx on public.invoice_lines (product_id);
create trigger invoice_lines_updated_at before update on public.invoice_lines
  for each row execute function private.set_updated_at();

-- Lines of a finalised invoice can't be added, changed, moved or removed.
create function private.guard_finalised_invoice_lines()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.invoices i
    where i.id in (old.invoice_id, new.invoice_id) and i.finalised_at is not null
  ) then
    raise exception 'Lines on a finalised invoice can''t be changed. Void it or issue a credit note.';
  end if;
  return coalesce(new, old);
end
$$;

create trigger invoice_lines_guard_finalised before insert or update or delete on public.invoice_lines
  for each row execute function private.guard_finalised_invoice_lines();

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,
  invoice_id uuid not null references public.invoices (id),
  paid_on date not null default current_date,
  amount numeric(12, 2) not null check (amount <> 0),  -- negative = refund
  method text not null check (method in ('cash', 'eftpos', 'card', 'bank_transfer', 'other')),
  reference text,
  created_by uuid references public.staff (id) on delete set null,
  xero_payment_id text unique,
  xero_sync_status text,
  created_at timestamptz not null default now()
);

create index payments_invoice_id_idx on public.payments (invoice_id);
create index payments_created_by_idx on public.payments (created_by);

-- A payment already in Xero is corrected in Xero, not edited or deleted here.
create function private.guard_synced_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.xero_payment_id is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE'
     or (new.invoice_id, new.paid_on, new.amount, new.method, new.xero_payment_id)
        is distinct from (old.invoice_id, old.paid_on, old.amount, old.method, old.xero_payment_id) then
    raise exception 'Payment is already in Xero and can''t be changed here.';
  end if;
  return new;
end
$$;

create trigger payments_guard_synced before update or delete on public.payments
  for each row execute function private.guard_synced_payment();

-- ---------------------------------------------------------------------------
-- Bookings (the diary). DRAFT: shape will follow floor feedback in B3.
-- ---------------------------------------------------------------------------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  imported_id text unique,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  staff_id uuid references public.staff (id) on delete set null,  -- mechanic; null = unassigned
  customer_id uuid references public.customers (id) on delete set null,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  invoice_id uuid references public.invoices (id) on delete set null,  -- the job card, once opened
  title text,
  notes text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index bookings_starts_at_idx on public.bookings (starts_at);
create index bookings_staff_id_idx on public.bookings (staff_id);
create index bookings_customer_id_idx on public.bookings (customer_id);
create index bookings_vehicle_id_idx on public.bookings (vehicle_id);
create index bookings_invoice_id_idx on public.bookings (invoice_id);
create trigger bookings_updated_at before update on public.bookings
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Function privileges: trigger-only helpers, nobody calls them directly.
-- ---------------------------------------------------------------------------

revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.record_rego_change() from public, anon, authenticated;
revoke all on function private.guard_finalised_invoice() from public, anon, authenticated;
revoke all on function private.guard_finalised_invoice_lines() from public, anon, authenticated;
revoke all on function private.guard_synced_payment() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grants and RLS. Same gate as staff: no active staff row, no access.
-- ---------------------------------------------------------------------------

-- Standard business tables: active staff read and write, only admins delete.
do $$
declare
  t text;
begin
  foreach t in array array['customers', 'customer_contacts', 'vehicles', 'products',
                           'invoices', 'invoice_lines', 'bookings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format($p$create policy "active staff can read %1$s" on public.%1$I
                      for select to authenticated using ((select private.staff_role()) is not null)$p$, t);
    execute format($p$create policy "active staff can add %1$s" on public.%1$I
                      for insert to authenticated with check ((select private.staff_role()) is not null)$p$, t);
    execute format($p$create policy "active staff can edit %1$s" on public.%1$I
                      for update to authenticated
                      using ((select private.staff_role()) is not null)
                      with check ((select private.staff_role()) is not null)$p$, t);
    execute format($p$create policy "admins can delete %1$s" on public.%1$I
                      for delete to authenticated using ((select private.staff_role()) = 'admin')$p$, t);
  end loop;
end
$$;

-- Rego history: read-only for staff; only the trigger writes it.
alter table public.vehicle_rego_history enable row level security;
revoke all on public.vehicle_rego_history from anon, authenticated;
grant select on public.vehicle_rego_history to authenticated;
grant all on public.vehicle_rego_history to service_role;
create policy "active staff can read rego history" on public.vehicle_rego_history
  for select to authenticated using ((select private.staff_role()) is not null);

-- Payments: everyone sees them, advisors and admins record them, only admins delete.
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant all on public.payments to service_role;
create policy "active staff can read payments" on public.payments
  for select to authenticated using ((select private.staff_role()) is not null);
create policy "advisors and admins can record payments" on public.payments
  for insert to authenticated with check ((select private.staff_role()) in ('admin', 'advisor'));
create policy "advisors and admins can edit payments" on public.payments
  for update to authenticated
  using ((select private.staff_role()) in ('admin', 'advisor'))
  with check ((select private.staff_role()) in ('admin', 'advisor'));
create policy "admins can delete payments" on public.payments
  for delete to authenticated using ((select private.staff_role()) = 'admin');
