-- B5: Xero sync (invoices, credit notes, contacts, customer payments).
--
--  * xero_settings: account codes, tax types and the cutover date, as data, so the
--    accountant's answers are row edits, not code changes. Seeded with what Workshop
--    Software uses today (docs/ws-analysis.md §5). Nothing is sent to Xero until
--    cutover_date is set, and nothing dated before it is ever sent.
--  * xero_error: why the last send failed, shown on the Xero page.
--  * An invoice's Xero ID, once stored, can't be changed or cleared (that's what stops a
--    re-push). Payments already freeze theirs (guard_synced_payment).
--
-- The sync runs server-side with the secret key (lib/xero.ts), so it needs no new
-- staff policies on invoices/payments/customers.

create table public.xero_settings (
  key text primary key,
  value text not null,
  note text
);
alter table public.xero_settings enable row level security;
revoke all on public.xero_settings from anon, authenticated;
grant select on public.xero_settings to authenticated;
grant update (value) on public.xero_settings to authenticated;
grant all on public.xero_settings to service_role;
create policy "active staff can read xero settings" on public.xero_settings
  for select to authenticated using ((select private.staff_role()) is not null);
create policy "admins can change xero settings" on public.xero_settings
  for update to authenticated
  using ((select private.staff_role()) = 'admin')
  with check ((select private.staff_role()) = 'admin');

insert into public.xero_settings (key, value, note) values
  ('account.default', '200', 'Sales account for every line type without its own row'),
  ('account.freight', '209', 'Freight lines'),
  ('payments_account', '11100', 'Bank account customer payments and refunds go to'),
  ('tax.gst', 'OUTPUT', 'Xero tax type for lines with GST'),
  ('tax.gst_free', 'EXEMPTOUTPUT', 'Xero tax type for GST-free lines');
-- cutover_date is added at go-live: insert into public.xero_settings values ('cutover_date', 'YYYY-MM-DD', '...').

alter table public.invoices add column xero_error text;
alter table public.payments add column xero_error text;

create function private.guard_xero_invoice_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.xero_invoice_id is not null and new.xero_invoice_id is distinct from old.xero_invoice_id then
    raise exception 'The Xero link can''t be changed once it''s set.';
  end if;
  return new;
end
$$;

create trigger invoices_guard_xero_id before update of xero_invoice_id on public.invoices
  for each row execute function private.guard_xero_invoice_id();
