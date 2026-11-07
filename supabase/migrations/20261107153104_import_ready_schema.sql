-- DRAFT revision after profiling the real WS export (docs/export-profile.md).
--  * Prices include GST: lines store their ex-GST subtotal and GST verbatim.
--  * Discounts: invoice totals only add up with the stored discount.
--  * next_service_hours in WS is really the next-service odometer.
--  * WS credit notes are standalone credits, not tied to one invoice.

-- Invoice-level discount, carried verbatim and frozen once finalised.
alter table public.invoices add column discount_total numeric(12, 2) not null default 0;

-- WS credits don't reference the invoice they credit. Keep the column for credits we
-- issue ourselves, but stop requiring it.
alter table public.invoices drop constraint invoices_check;

-- Lines: verbatim ex-GST subtotal, GST and unit cost. unit_gst becomes optional because
-- WS only gives GST per line, and deriving a per-unit figure would be recomputing GST.
alter table public.invoice_lines
  add column line_subtotal numeric(12, 2),
  add column line_gst numeric(12, 2),
  add column unit_cost numeric(12, 4);
alter table public.invoice_lines alter column unit_gst drop not null;
comment on column public.invoice_lines.unit_price is 'GST-inclusive when the invoice''s price_includes_tax is true (almost all WS invoices)';
comment on column public.invoice_lines.line_amount is 'Line total as charged (GST-inclusive when price_includes_tax). Stored, never recomputed.';

alter table public.vehicles add column next_service_km integer check (next_service_km >= 0);

-- Re-create the finalised-invoice guard so discount_total is frozen too.
create or replace function private.guard_finalised_invoice()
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
      new.discount_total, new.finalised_at, new.imported_id)
     is distinct from
     (old.doc_type, old.invoice_number, old.credit_note_for_id, old.customer_id, old.vehicle_id,
      old.post_date, old.price_includes_tax, old.subtotal, old.gst, old.rounding, old.total,
      old.discount_total, old.finalised_at, old.imported_id)
     or (old.voided and not new.voided) then
    raise exception 'Invoice % is finalised and can''t be changed. Void it or issue a credit note.',
      coalesce(old.invoice_number, old.id::text);
  end if;
  return new;
end
$$;
