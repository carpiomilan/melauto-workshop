-- B4a: one lower-case "company first last" column so a search for "jordan testperson"
-- matches across name parts. ~2,500 customers: a plain scan is fast; add a trigram index
-- if search ever slows down.
alter table public.customers
  add column search_name text generated always as (
    lower(trim(coalesce(company_name, '') || ' ' || coalesce(first_name, '') || ' ' || coalesce(last_name, '')))
  ) stored;
