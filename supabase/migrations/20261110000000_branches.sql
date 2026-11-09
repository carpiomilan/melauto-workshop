-- Branches (locations). One app and one database for every Mel branch; each branch's data
-- is its own (customers, vehicles, products, job cards, invoices, bookings, payments, Xero
-- settings). The North starts empty; everything already here is Truganina.
--
--  * public.locations: branch details printed on its invoices (each branch has its own ABN
--    and Xero), plus its own numbering (prefix + starting number).
--  * public.staff_locations: which logins may use which branch. DEVELOPERS ONLY: no app role
--    can insert, change or delete rows; the one exception is public.grant_current_branch(),
--    which gives a brand-new login (no branches yet) the branch its admin is working in.
--  * private.current_location(): the branch a request works in. Signed-in staff: the branch
--    the app asks for (x-location header, from the branch switcher) if they have access to
--    it, else their first branch (sort_order, then name). Sessions with no signed-in user (import, seed,
--    restore, the secret key): the app.location setting.
--  * Every business table gets location_id (defaulting to the current branch), and a
--    RESTRICTIVE policy that ANDs "only the current branch" onto the existing policies.
--    Child tables (lines, payments, contacts, rego history) follow their parent row.
--  * Uniqueness that was global becomes per branch (item codes, invoice numbers, VINs,
--    WS import ids, Xero ids), and a trigger stops records linking across branches.

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]+$'),
  name text not null,
  business_name text not null default 'Mel Auto Care',
  abn text,
  address text,
  phone text,
  email text,
  website text,
  payment_note text,                 -- e.g. bank details, printed at the bottom of invoices
  number_prefix text not null default '' check (number_prefix ~ '^[A-Z]*$'),
  number_start bigint not null default 1 check (number_start > 0),
  sort_order smallint not null default 100,  -- default branch for multi-branch logins = lowest
  created_at timestamptz not null default now()
);

insert into public.locations (id, code, name, abn, address, phone, email, website, sort_order) values
  ('b1a00000-0000-4000-8000-000000000001', 'truganina', 'Truganina', '88 219 383 752',
   '14/20 Prosperity Street, Truganina VIC 3029', '0403 590 048', 'milan@melautocare.com.au', 'melautocare.com.au', 1),
  ('b1a00000-0000-4000-8000-000000000002', 'north', 'The North', null, null, null, null, null, 2);

create table public.staff_locations (
  staff_id uuid not null references public.staff (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  primary key (staff_id, location_id)
);
create index staff_locations_location_id_idx on public.staff_locations (location_id);

-- Everyone already here works at Truganina.
insert into public.staff_locations (staff_id, location_id)
select id, 'b1a00000-0000-4000-8000-000000000001' from public.staff;

create function private.current_location()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  -- Signed-in staff are known by their JWT (current_user is the owner inside this function).
  select case when auth.uid() is not null then (
    select sl.location_id
      from public.staff_locations sl
      join public.locations l on l.id = sl.location_id
     where sl.staff_id = auth.uid()
     order by sl.location_id::text = coalesce((nullif(current_setting('request.headers', true), '')::json ->> 'x-location'), '') desc,
              l.sort_order, l.name
     limit 1)
  else nullif(current_setting('app.location', true), '')::uuid end
$$;
revoke all on function private.current_location() from public, anon;
grant execute on function private.current_location() to authenticated;

alter table public.locations enable row level security;
revoke all on public.locations from anon, authenticated;
grant select on public.locations to authenticated;
grant all on public.locations to service_role;
create policy "staff can read their branches" on public.locations
  for select to authenticated
  using (exists (select 1 from public.staff_locations sl where sl.location_id = id and sl.staff_id = (select auth.uid())));

alter table public.staff_locations enable row level security;
revoke all on public.staff_locations from anon, authenticated;
grant select on public.staff_locations to authenticated;  -- no insert/update/delete: developers only
grant all on public.staff_locations to service_role;
create policy "staff can read their own branch access" on public.staff_locations
  for select to authenticated using (staff_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- A branch on every business table. Adding the column with Truganina as the default fills
-- every existing row without firing triggers (finalised and voided records stay untouched).
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['customers', 'vehicles', 'products', 'invoices', 'bookings', 'xero_settings'] loop
    execute format($f$alter table public.%I add column location_id uuid not null
                      default 'b1a00000-0000-4000-8000-000000000001' references public.locations (id)$f$, t);
    execute format('alter table public.%I alter column location_id set default private.current_location()', t);
    execute format('create index %I on public.%I (location_id)', t || '_location_id_idx', t);
    execute format($p$create policy "current branch only" on public.%I as restrictive for all to authenticated
                      using (location_id = (select private.current_location()))
                      with check (location_id = (select private.current_location()))$p$, t);
  end loop;
end
$$;

-- Child rows follow their parent.
create policy "current branch only" on public.invoice_lines as restrictive for all to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and i.location_id = (select private.current_location())))
  with check (exists (select 1 from public.invoices i where i.id = invoice_id and i.location_id = (select private.current_location())));
create policy "current branch only" on public.payments as restrictive for all to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id and i.location_id = (select private.current_location())))
  with check (exists (select 1 from public.invoices i where i.id = invoice_id and i.location_id = (select private.current_location())));
create policy "current branch only" on public.customer_contacts as restrictive for all to authenticated
  using (exists (select 1 from public.customers c where c.id = customer_id and c.location_id = (select private.current_location())))
  with check (exists (select 1 from public.customers c where c.id = customer_id and c.location_id = (select private.current_location())));
create policy "current branch only" on public.vehicle_rego_history as restrictive for all to authenticated
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id and v.location_id = (select private.current_location())))
  with check (exists (select 1 from public.vehicles v where v.id = vehicle_id and v.location_id = (select private.current_location())));

-- Staff: you always see yourself; otherwise only staff of the branch you're working in.
-- (Admins can still add a login; it has no branch until grant_current_branch() runs.)
create function private.in_current_branch(staff uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff_locations sl where sl.staff_id = staff and sl.location_id = private.current_location())
$$;
revoke all on function private.in_current_branch(uuid) from public, anon;
grant execute on function private.in_current_branch(uuid) to authenticated;

create policy "current branch only (read)" on public.staff as restrictive for select to authenticated
  using (id = (select auth.uid()) or private.in_current_branch(id));
create policy "current branch only (edit)" on public.staff as restrictive for update to authenticated
  using (private.in_current_branch(id)) with check (private.in_current_branch(id));
create policy "current branch only (remove)" on public.staff as restrictive for delete to authenticated
  using (private.in_current_branch(id));

-- A brand-new login gets the admin's current branch. Anything else is for the developers.
create function public.grant_current_branch(new_staff uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc uuid := private.current_location();
begin
  if private.staff_role() is distinct from 'admin' then
    raise exception 'Only admins can add staff.' using errcode = '42501';
  end if;
  if loc is null then
    raise exception 'No current branch.';
  end if;
  if not exists (select 1 from public.staff where id = new_staff) then
    raise exception 'That staff member doesn''t exist.';
  end if;
  if exists (select 1 from public.staff_locations where staff_id = new_staff) then
    raise exception 'Branch access for existing staff is set by the developers.';
  end if;
  insert into public.staff_locations (staff_id, location_id) values (new_staff, loc);
end
$$;
revoke all on function public.grant_current_branch(uuid) from public, anon;
grant execute on function public.grant_current_branch(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Per-branch uniqueness
-- ---------------------------------------------------------------------------

alter table public.customers drop constraint customers_imported_id_key, add unique (location_id, imported_id);
alter table public.customers drop constraint customers_xero_contact_id_key, add unique (location_id, xero_contact_id);
alter table public.vehicles drop constraint vehicles_imported_id_key, add unique (location_id, imported_id);
alter table public.vehicles drop constraint vehicles_vin_key, add unique (location_id, vin);
alter table public.products drop constraint products_imported_id_key, add unique (location_id, imported_id);
alter table public.products drop constraint products_item_code_key, add unique (location_id, item_code);
alter table public.invoices drop constraint invoices_imported_id_key, add unique (location_id, imported_id);
alter table public.invoices drop constraint invoices_invoice_number_key, add unique (location_id, invoice_number);
alter table public.invoices drop constraint invoices_xero_invoice_id_key, add unique (location_id, xero_invoice_id);
alter table public.bookings drop constraint bookings_imported_id_key, add unique (location_id, imported_id);
alter table public.xero_settings drop constraint xero_settings_pkey, add primary key (location_id, key);

-- ---------------------------------------------------------------------------
-- No links across branches (FK checks ignore RLS, so a known id could otherwise be used).
-- ---------------------------------------------------------------------------

create function private.same_branch()
returns trigger
language plpgsql
security definer  -- must see the other branch's row to refuse it (RLS would hide it)
set search_path = ''
as $$
declare
  bad boolean := false;
begin
  if tg_table_name = 'invoices' then
    bad := exists (select 1 from public.customers where id = new.customer_id and location_id <> new.location_id)
        or exists (select 1 from public.vehicles where id = new.vehicle_id and location_id <> new.location_id)
        or exists (select 1 from public.invoices where id = new.credit_note_for_id and location_id <> new.location_id);
  elsif tg_table_name = 'bookings' then
    bad := exists (select 1 from public.customers where id = new.customer_id and location_id <> new.location_id)
        or exists (select 1 from public.vehicles where id = new.vehicle_id and location_id <> new.location_id)
        or exists (select 1 from public.invoices where id = new.invoice_id and location_id <> new.location_id);
  elsif tg_table_name = 'vehicles' then
    bad := exists (select 1 from public.customers where id = new.customer_id and location_id <> new.location_id);
  elsif tg_table_name = 'invoice_lines' then
    bad := exists (select 1 from public.products p join public.invoices i on i.id = new.invoice_id
                    where p.id = new.product_id and p.location_id <> i.location_id);
  end if;
  if bad then
    raise exception 'That belongs to another branch.';
  end if;
  return new;
end
$$;

create trigger invoices_same_branch before insert or update of customer_id, vehicle_id, credit_note_for_id, location_id on public.invoices
  for each row execute function private.same_branch();
create trigger bookings_same_branch before insert or update of customer_id, vehicle_id, invoice_id, location_id on public.bookings
  for each row execute function private.same_branch();
create trigger vehicles_same_branch before insert or update of customer_id, location_id on public.vehicles
  for each row execute function private.same_branch();
create trigger invoice_lines_same_branch before insert or update of product_id, invoice_id on public.invoice_lines
  for each row execute function private.same_branch();

-- ---------------------------------------------------------------------------
-- Numbering: one series per branch, `prefix || n`, from the branch's starting number.
-- ---------------------------------------------------------------------------

drop function if exists private.next_document_number();
create function private.next_document_number(loc uuid)
returns text
language plpgsql
volatile
security definer  -- must see the whole branch's numbers whatever the caller's RLS
set search_path = ''
as $$
declare
  p text;
  start bigint;
  n bigint;
begin
  select number_prefix, number_start into p, start from public.locations where id = loc;
  if not found then
    raise exception 'Unknown branch.';
  end if;
  -- One at a time per branch, so two devices can't take the same number.
  perform pg_advisory_xact_lock(hashtext('public.invoices document number ' || loc::text));
  select greatest(coalesce(max(x), 0) + 1, start) into n
  from (
    select substr(job_card_number, length(p) + 1)::bigint as x from public.invoices
     where location_id = loc and job_card_number ~ ('^' || p || '[0-9]{1,15}$')
    union all
    select substr(invoice_number, length(p) + 1)::bigint from public.invoices
     where location_id = loc and invoice_number ~ ('^' || p || '[0-9]{1,15}$')
  ) numbers;
  return p || n::text;
end
$$;
revoke all on function private.next_document_number(uuid) from public, anon;
grant execute on function private.next_document_number(uuid) to authenticated;

create or replace function private.number_new_document()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.job_card_number is null then
    new.job_card_number := private.next_document_number(new.location_id);
  end if;
  return new;
end
$$;

-- Same as …110851_deposits, with numbering per branch.
create or replace function private.finalise_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  role text;
  s record;
  parent record;
  credited numeric(12, 2);
  applied numeric(12, 2) := 0;
  deposits numeric(12, 2) := 0;
  p text;
begin
  if old.finalised_at is not null or new.finalised_at is null or current_user <> 'authenticated' then
    return new;
  end if;
  role := private.staff_role();
  if role is null or role not in ('admin', 'advisor') then
    raise exception 'Only advisors and admins can finalise invoices.' using errcode = '42501';
  end if;
  if new.doc_type not in ('invoice', 'credit_note') then
    raise exception 'A quote can''t be finalised. Turn it into a job card first.';
  end if;
  if new.voided then
    raise exception 'A voided job card can''t be finalised.';
  end if;
  if new.customer_id is null then
    raise exception 'Add the customer before finalising.';
  end if;

  select count(*) as line_count,
         count(*) filter (where line_amount is null or line_subtotal is null or line_gst is null
                             or line_subtotal + line_gst <> line_amount) as bad_lines,
         coalesce(sum(line_subtotal), 0) as subtotal,
         coalesce(sum(line_gst), 0) as gst,
         coalesce(sum(line_amount), 0) as total
    into s
    from public.invoice_lines
   where invoice_id = new.id;
  if s.line_count = 0 then
    raise exception 'Add at least one line before finalising.';
  end if;
  if s.bad_lines > 0 then
    raise exception 'A line''s GST doesn''t add up. Remove it and add it again.';
  end if;
  if s.total < 0 then
    raise exception 'The total can''t be negative. Use a credit note instead.';
  end if;

  if new.doc_type = 'credit_note' then
    select doc_type, finalised_at, voided, total, balance_due into parent
      from public.invoices where id = new.credit_note_for_id for update;
    if not found or parent.finalised_at is null or parent.doc_type <> 'invoice' or parent.voided then
      raise exception 'A credit note must be for a finalised invoice that isn''t voided.';
    end if;
    select coalesce(sum(total), 0) into credited from public.invoices
     where credit_note_for_id = new.credit_note_for_id and doc_type = 'credit_note'
       and finalised_at is not null and not voided and id <> new.id;
    if credited + s.total > parent.total then
      raise exception 'That credits more than the invoice total (% already credited).',
        to_char(credited, 'FM$999,999,990.00');
    end if;
    applied := least(s.total, greatest(parent.balance_due, 0));
    new.credit_applied := applied;
    update public.invoices set balance_due = balance_due - applied where id = new.credit_note_for_id;
  else
    select coalesce(sum(amount), 0) into deposits from public.payments where invoice_id = new.id;
    if deposits > s.total then
      raise exception 'Deposits (%) are more than the total (%). Refund the difference first.',
        to_char(deposits, 'FM$999,999,990.00'), to_char(s.total, 'FM$999,999,990.00');
    end if;
  end if;

  new.subtotal := s.subtotal;
  new.gst := s.gst;
  new.total := s.total;
  new.rounding := 0;
  new.discount_total := 0;
  new.balance_due := s.total - applied - deposits;
  new.post_date := (now() at time zone 'Australia/Melbourne')::date;
  new.finalised_at := now();
  new.job_status := 'finalised';
  new.needs_xero_sync := true;
  -- Keep the job card's number unless it's already an invoice number in this branch.
  select number_prefix into p from public.locations where id = new.location_id;
  if new.job_card_number ~ ('^' || p || '[0-9]{1,15}$')
     and not exists (select 1 from public.invoices
                      where invoice_number = new.job_card_number and location_id = new.location_id) then
    new.invoice_number := new.job_card_number;
  else
    new.invoice_number := private.next_document_number(new.location_id);
  end if;
  return new;
end
$$;

-- Developer-mode delete: only the branch you're working in.
create or replace function public.delete_test_document(doc uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d record;
begin
  if private.staff_role() is distinct from 'admin' then
    raise exception 'Only admins can delete test documents.' using errcode = '42501';
  end if;
  select id, doc_type, imported_id, xero_invoice_id, finalised_at, credit_note_for_id, credit_applied, location_id
    into d from public.invoices where id = doc for update;
  if not found or d.location_id is distinct from private.current_location() then
    raise exception 'That document doesn''t exist (already deleted?).';
  end if;
  if exists (select 1 from public.xero_settings where key = 'cutover_date' and location_id = d.location_id) then
    raise exception 'Deleting is switched off after go-live. Void it or issue a credit note instead.';
  end if;
  if d.imported_id is not null then
    raise exception 'Records imported from Workshop Software can''t be deleted.';
  end if;
  if d.xero_invoice_id is not null
     or exists (select 1 from public.payments where invoice_id = doc and xero_payment_id is not null) then
    raise exception 'This is in Xero, so it can''t be deleted. Void it or issue a credit note.';
  end if;
  if exists (select 1 from public.invoices where credit_note_for_id = doc) then
    raise exception 'A credit note points at this invoice. Delete the credit note first.';
  end if;

  perform set_config('app.delete_test_document', 'on', true);
  delete from public.payments where invoice_id = doc;
  delete from public.invoice_lines where invoice_id = doc;
  if d.doc_type = 'credit_note' and d.finalised_at is not null and d.credit_applied <> 0 then
    update public.invoices set balance_due = balance_due + d.credit_applied where id = d.credit_note_for_id;
  end if;
  delete from public.invoices where id = doc;
  perform set_config('app.delete_test_document', 'off', true);
end
$$;
