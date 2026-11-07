-- B3: staff must be able to remove a mistaken line from an OPEN job card. B2 limited
-- every delete to admins, including invoice_lines. Finalised invoices stay protected by
-- the guard_finalised_invoice_lines trigger, which blocks deletes regardless of role.
drop policy "admins can delete invoice_lines" on public.invoice_lines;

create policy "active staff can delete invoice_lines" on public.invoice_lines
  for delete to authenticated using ((select private.staff_role()) is not null);
