-- Delete test documents before go-live (user's call, for a clean shadow run: numbering is
-- max + 1, so deleting the newest test documents puts the next number back in step with WS).
--
-- Only through public.delete_test_document(), and only when ALL of these hold:
--  * the caller is an active admin (the app also asks for their password again);
--  * xero_settings has no cutover_date (set at go-live, which switches this off for good);
--  * the document was made in this app (never anything imported from WS);
--  * nothing of it is in Xero, and no credit note points at it (delete those first).
-- Everything else keeps the usual rules: finalised invoices can't be deleted or edited.
--
-- The finalised/voided guards stand aside only for this function's own statements, via a
-- transaction-local flag that clients can't set (PostgREST only exposes the public schema).

create or replace function private.guard_finalised_invoice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('app.delete_test_document', true) = 'on' then
    return coalesce(new, old);
  end if;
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

create or replace function private.guard_finalised_invoice_lines()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('app.delete_test_document', true) = 'on' then
    return coalesce(new, old);
  end if;
  if exists (
    select 1 from public.invoices i
    where i.id in (old.invoice_id, new.invoice_id) and (i.finalised_at is not null or i.voided)
  ) then
    raise exception 'Lines on a finalised or voided document can''t be changed.';
  end if;
  return coalesce(new, old);
end
$$;

create function public.delete_test_document(doc uuid)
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
  if exists (select 1 from public.xero_settings where key = 'cutover_date') then
    raise exception 'Deleting is switched off after go-live. Void it or issue a credit note instead.';
  end if;
  select id, doc_type, imported_id, xero_invoice_id, finalised_at, credit_note_for_id, credit_applied
    into d from public.invoices where id = doc for update;
  if not found then
    raise exception 'That document doesn''t exist (already deleted?).';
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
  delete from public.payments where invoice_id = doc;  -- balance triggers undo them
  delete from public.invoice_lines where invoice_id = doc;
  -- A finalised credit note took credit_applied off its invoice: give it back.
  if d.doc_type = 'credit_note' and d.finalised_at is not null and d.credit_applied <> 0 then
    update public.invoices set balance_due = balance_due + d.credit_applied where id = d.credit_note_for_id;
  end if;
  delete from public.invoices where id = doc;  -- bookings keep their slot (invoice_id set null)
  perform set_config('app.delete_test_document', 'off', true);
end
$$;

revoke all on function public.delete_test_document(uuid) from public, anon;
grant execute on function public.delete_test_document(uuid) to authenticated;
