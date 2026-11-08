-- B4b invoicing: document numbers, finalising, and payments that keep balance_due right.
--
-- Rules, enforced here so no app path can skip them:
--  * Job cards, quotes and invoices share one number series, as in WS (50002…55565 at the
--    trial import). A new document gets max(existing number) + 1. The invoice keeps its
--    job card's number when finalised (WS did this for 5,069 of 5,102).
--  * When staff finalise (set finalised_at from the app), the database fills in the totals
--    by adding up the stored line amounts, the number, today's date (Melbourne) and the
--    balance. Whatever totals the app sent are ignored. Only advisors and admins can do it.
--    Historical GST is never recalculated: the import runs as postgres, so this is skipped
--    and imported totals stay exactly as WS stored them.
--  * A payment moves balance_due by its amount (refunds are negative). It adjusts rather
--    than recalculates, because WS payment history wasn't imported: an imported invoice's
--    balance_due already reflects payments made in WS.

-- ---------------------------------------------------------------------------
-- Document numbers
-- ---------------------------------------------------------------------------

-- ponytail: max()+1 over ~5k rows under a lock, so a re-import never needs a sequence
-- reset. Add a counter table if this ever shows up as slow.
create function private.next_document_number()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  n bigint;
begin
  -- One at a time, so two devices can't take the same number. Held until commit, and the
  -- query below takes a fresh snapshot, so it sees the previous holder's row.
  perform pg_advisory_xact_lock(hashtext('public.invoices document number'));
  select coalesce(max(x), 0) + 1 into n
  from (
    select job_card_number::bigint as x from public.invoices where job_card_number ~ '^[0-9]{1,15}$'
    union all
    select invoice_number::bigint from public.invoices where invoice_number ~ '^[0-9]{1,15}$'
  ) numbers;
  return n::text;
end
$$;

revoke all on function private.next_document_number() from public, anon;
grant execute on function private.next_document_number() to authenticated;

create function private.number_new_document()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.job_card_number is null then
    new.job_card_number := private.next_document_number();
  end if;
  return new;
end
$$;

create trigger invoices_number_new before insert on public.invoices
  for each row execute function private.number_new_document();

-- ---------------------------------------------------------------------------
-- Finalising
-- ---------------------------------------------------------------------------

create function private.finalise_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  role text := private.staff_role();
  s record;
begin
  -- Only the app's path (staff sessions). The importer, seed and restores run as postgres
  -- and carry stored values verbatim.
  if old.finalised_at is not null or new.finalised_at is null or current_user <> 'authenticated' then
    return new;
  end if;
  if role is null or role not in ('admin', 'advisor') then
    raise exception 'Only advisors and admins can finalise invoices.' using errcode = '42501';
  end if;
  if new.doc_type <> 'invoice' then
    raise exception 'Only a job card can be finalised, not a quote or credit note.';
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

  new.subtotal := s.subtotal;
  new.gst := s.gst;
  new.total := s.total;
  new.rounding := 0;
  new.discount_total := 0;
  new.balance_due := s.total;  -- payments are only taken once finalised
  new.post_date := (now() at time zone 'Australia/Melbourne')::date;
  new.finalised_at := now();
  new.job_status := 'finalised';
  new.needs_xero_sync := true;
  -- Keep the job card's number unless it's already an invoice number (WS did this too).
  if new.job_card_number ~ '^[0-9]{1,15}$'
     and not exists (select 1 from public.invoices where invoice_number = new.job_card_number) then
    new.invoice_number := new.job_card_number;
  else
    new.invoice_number := private.next_document_number();
  end if;
  return new;
end
$$;

-- Fires before invoices_guard_finalised (triggers run in name order); that guard only
-- protects rows that were already finalised.
create trigger invoices_finalise before update of finalised_at on public.invoices
  for each row execute function private.finalise_invoice();

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------

alter table public.payments alter column paid_on set default (now() at time zone 'Australia/Melbourne')::date;

create function private.apply_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  inv record;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.invoices set balance_due = balance_due + old.amount where id = old.invoice_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    select doc_type, finalised_at, voided into inv from public.invoices where id = new.invoice_id;
    if inv.finalised_at is null or inv.doc_type <> 'invoice' or inv.voided then
      raise exception 'Payments can only be recorded on a finalised invoice that isn''t voided.';
    end if;
    update public.invoices set balance_due = balance_due - new.amount where id = new.invoice_id;
  end if;

  select balance_due, total into inv from public.invoices
   where id = case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
  if inv.balance_due < 0 then
    raise exception 'That''s more than the balance owing.';
  end if;
  if inv.balance_due > inv.total then
    raise exception 'That refund is more than was paid.';
  end if;
  if tg_op = 'UPDATE' and old.invoice_id <> new.invoice_id then
    raise exception 'Record the payment again on the other invoice instead of moving it.';
  end if;
  return null;
end
$$;

create trigger payments_apply after insert or update or delete on public.payments
  for each row execute function private.apply_payment();
