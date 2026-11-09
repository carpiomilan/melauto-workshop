-- Products carry WS's default line comments (e.g. the SERVICE checklist): `comment` prints
-- under the line on the invoice, `job_card_comment` is for the mechanic. Picking a product
-- copies them onto the job card line, where they can be changed for that job only.
-- Existing grants/RLS on products cover the new columns.
alter table public.products
  add column comment text,
  add column job_card_comment text;
