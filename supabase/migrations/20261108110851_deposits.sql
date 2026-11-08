-- Deposits on open job cards. Builds on …100745 (finalise, payments) and …105243 (void).
--
--  * A payment on an open job card is a deposit. balance_due isn't used until the job card
--    is finalised (its total isn't known yet), so a deposit leaves it alone; refunds can't
--    take the deposits below zero.
--  * Finalising: the invoice owes its total less the deposits. Deposits can't exceed the
--    total (refund the difference first).
--  * An open job card holding a deposit can't be voided (refund it first). Quotes and draft
--    credit notes take no payments.
--  * Turning a quote into a job card is just doc_type quote → invoice on the open document
--    (keeps its number and lines); no rule needed beyond the existing ones.

create or replace function private.apply_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  inv record;
  doc uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
begin
  if tg_op = 'UPDATE' and old.invoice_id <> new.invoice_id then
    raise exception 'Record the payment again on the other invoice instead of moving it.';
  end if;
  select doc_type, finalised_at, voided into inv from public.invoices where id = doc;

  if inv.finalised_at is null then
    -- Deposit on an open job card.
    if tg_op <> 'DELETE' and (inv.doc_type <> 'invoice' or inv.voided) then
      raise exception 'Deposits can only be taken on an open job card that isn''t voided.';
    end if;
    if (select coalesce(sum(amount), 0) from public.payments where invoice_id = doc) < 0 then
      raise exception 'That refund is more than the deposits paid.';
    end if;
    return null;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    update public.invoices set balance_due = balance_due + old.amount where id = old.invoice_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    if inv.doc_type not in ('invoice', 'credit_note') or inv.voided then
      raise exception 'Payments can only be recorded on a finalised invoice or credit note that isn''t voided.';
    end if;
    update public.invoices set balance_due = balance_due - new.amount where id = new.invoice_id;
  end if;

  -- The most a document can be owed: an invoice's total less what credit notes took off
  -- it; a credit note's total less what it took off its invoice (the refund owed).
  select i.doc_type, i.balance_due,
         i.total - case when i.doc_type = 'credit_note' then i.credit_applied
                        else coalesce((select sum(c.credit_applied) from public.invoices c
                                        where c.credit_note_for_id = i.id and c.doc_type = 'credit_note'
                                          and c.finalised_at is not null), 0) end as ceiling
    into inv
    from public.invoices i
   where i.id = doc;
  if inv.balance_due < 0 then
    raise exception '%', case when inv.doc_type = 'credit_note'
      then 'That''s more than the refund owed.' else 'That''s more than the balance owing.' end;
  end if;
  if inv.balance_due > inv.ceiling then
    raise exception '%', case when inv.doc_type = 'credit_note'
      then 'A refund paid out on a credit note is a positive amount.' else 'That refund is more than was paid.' end;
  end if;
  return null;
end
$$;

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
begin
  -- Only the app's path (staff sessions). The importer, seed and restores run as postgres
  -- and carry stored values verbatim.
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
    -- Lock the invoice so two credit notes can't both squeeze under its total.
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
  -- Invoice: owed by the customer, less any deposits. Credit note: the part not taken off
  -- the invoice is a refund owed to the customer.
  new.balance_due := s.total - applied - deposits;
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

create or replace function private.void_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  role text;
begin
  if old.voided or not new.voided or current_user <> 'authenticated' then
    return new;
  end if;
  role := private.staff_role();
  if role is null or role not in ('admin', 'advisor') then
    raise exception 'Only advisors and admins can void invoices.' using errcode = '42501';
  end if;
  if nullif(btrim(new.void_reason), '') is null then
    raise exception 'Give a reason for voiding.';
  end if;

  if old.finalised_at is null then
    -- Open job card, quote or draft credit note: never issued, never in Xero.
    if (select coalesce(sum(amount), 0) from public.payments where invoice_id = old.id) <> 0 then
      raise exception 'This job card holds a deposit. Refund it first, then void.';
    end if;
    new.voided_at := now();
    new.voided_by := auth.uid();
    new.needs_xero_sync := false;
    return new;
  end if;

  if old.doc_type <> 'invoice' then
    raise exception 'Only an invoice can be voided. Issue a corrected credit note instead.';
  end if;
  if old.imported_id is not null then
    raise exception 'Invoices from Workshop Software are already in Xero. Use a credit note instead.';
  end if;
  if old.xero_invoice_id is not null then
    raise exception 'This invoice is already in Xero. Use a credit note instead.';
  end if;
  if old.balance_due <> old.total or exists (select 1 from public.payments where invoice_id = old.id) then
    raise exception 'This invoice has payments. Use a credit note instead.';
  end if;
  if exists (select 1 from public.invoices where credit_note_for_id = old.id and finalised_at is not null) then
    raise exception 'This invoice has a credit note. Use another credit note instead.';
  end if;
  new.voided_at := now();
  new.voided_by := auth.uid();
  new.balance_due := 0;
  new.needs_xero_sync := false;  -- never sent, so nothing to send
  return new;
end
$$;
