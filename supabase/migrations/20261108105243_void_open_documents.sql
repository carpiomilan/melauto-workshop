-- Void (not delete) open job cards, quotes and draft credit notes, as Workshop Software
-- does. Nothing was issued for an open document, so voiding just closes it: advisors and
-- admins, with a reason, one way. A voided open document and its lines are then locked.
-- Finalised invoices keep the stricter rules from …100745_void_and_credit_notes.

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

-- A voided open document can't be edited or un-voided (finalised ones were already frozen).
create or replace function private.guard_finalised_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.finalised_at is null then
    if tg_op = 'UPDATE' and old.voided then
      raise exception 'Job card % is voided and can''t be changed.',
        coalesce(old.job_card_number, old.id::text);
    end if;
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Invoice % is finalised and can''t be deleted. Void it or issue a credit note.',
      coalesce(old.invoice_number, old.id::text);
  end if;
  if (new.doc_type, new.invoice_number, new.credit_note_for_id, new.customer_id, new.vehicle_id,
      new.post_date, new.price_includes_tax, new.subtotal, new.gst, new.rounding, new.total,
      new.discount_total, new.finalised_at, new.imported_id, new.credit_applied)
     is distinct from
     (old.doc_type, old.invoice_number, old.credit_note_for_id, old.customer_id, old.vehicle_id,
      old.post_date, old.price_includes_tax, old.subtotal, old.gst, old.rounding, old.total,
      old.discount_total, old.finalised_at, old.imported_id, old.credit_applied)
     or (old.voided and not new.voided)
     or (old.voided and (new.voided_at, new.void_reason, new.voided_by)
                        is distinct from (old.voided_at, old.void_reason, old.voided_by)) then
    raise exception 'Invoice % is finalised and can''t be changed. Void it or issue a credit note.',
      coalesce(old.invoice_number, old.id::text);
  end if;
  return new;
end
$$;

-- Lines of a finalised or voided document can't be added, changed, moved or removed.
create or replace function private.guard_finalised_invoice_lines()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.invoices i
    where i.id in (old.invoice_id, new.invoice_id) and (i.finalised_at is not null or i.voided)
  ) then
    raise exception 'Lines on a finalised or voided document can''t be changed.';
  end if;
  return coalesce(new, old);
end
$$;
