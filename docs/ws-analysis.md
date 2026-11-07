# Workshop Software — account analysis

Read-only analysis of the live account, 2026-11-07, done through Claude in Chrome.
Nothing was created, edited, deleted, sent or downloaded. Only GET requests were made.
**This file deliberately has no customer data.** It records structure, field names and
counts only.

---

## 1. Headline findings

1. **There's a self-serve export.** It's under Actions → Export and Actions → QuickBooks
   Export, so you don't need to wait on a vendor ticket for the core data. See §2.
2. **The internal data model is invoice-centric.** A "job" is an invoice record carrying
   a job status. Quotes and credits are the same table with a different type. See §4.
3. **Xero is connected** (one org). Invoices and customers already store their Xero IDs
   and sync status, which is what we need to avoid double-posting at cutover. See §5.
4. **The vendor's own import schema is available,** covering 9 entities and 235 fields
   with types and constraints. It's the best starting point for our schema. See the appendix.
5. **There are 178 open jobs.** Many are probably stale (never finalised). They need
   cleaning up before cutover, or they'll migrate as open work. See §6.

---

## 2. Data export options

### Actions → Export (`#/export`)

| Export | Notes |
|---|---|
| Customers | Can be paged by "start from record #" and "max records" |
| Vehicles | Same paging |
| Suppliers | Same paging |
| Products | Same paging |
| History | Filtered by date range. Has two download buttons, very likely **history headers** and **history lines**, matching the import side (Vehicle History plus Vehicle History Items/Lines) |

**Every export here is emailed, not downloaded** (checked 2026-11-08): clicking a
download icon opens "Export … To Email", asks for an address, and warns it can take up
to an hour. File format still unconfirmed (probably CSV). History needs a date range and
has two buttons (probably headers and lines).

### Actions → QuickBooks Export (`#/quickbooks_export`)

This page can export **Customers, Suppliers, Products, Invoices, Supplier Invoices,
Sales Credits, Supplier Credits, Customer Payments and Supplier Payments**, filtered by
date range. The file is emailed. Options include "Allow Previously Exported" and "Ignore
Imported". It also asks for GST and account mappings, but the export works without
QuickBooks being connected.

This is the route for **payments and credits**, which the standard Export page doesn't cover.

### Not covered by any export seen (ask the vendor, or extract via the API)

- Bookings (diary entries)
- Inspections / DVI, **including photos**
- SMS and email message history
- Loan car records
- Mechanic clock-on / timesheets
- Stock takes, the price matrix, and company lists (lookup values)
- **Xero IDs** (`xero_id`, `xero_sync_status`) are probably not in the CSV exports, but
  they're definitely in the API (§5)

---

## 3. Modules (full navigation, 57 routes)

**Core:** Dashboard, Booking Diary (calendar by month/week/day per mechanic),
Transaction Centre (tabs: Bookings, Inspections, Jobs, Orders, Supplier Invoices),
Mechanics Clock On, Customers, Vehicles, Suppliers, Products, Stock Take, Loan Car
Diary, Loan Vehicles, Analytics (Business Reports, Statements).

**CRM:** WorkshopWeb, Two Way SMS, Public Booking, Communication Centre, Customer
Portal, Video Settings, Reminders (automatic service, rego and booking reminders, plus
quote follow-ups).

**Inspections:** Groups, Templates, Settings.

**Integrations (available, not necessarily switched on):**
- Parts suppliers: Burson Ezyparts, Repco, Capricorn, Ashdown Ingram, PROLink, Oscar, HSY
- Data: WorkshopData (HaynesPro), Registration Lookup, Vehicle Visuals, vvGarage
- Accounting: MYOB AccountRight, QuickBooks Online, **Xero (connected)**
- Marketing: MailChimp, Podium, AMS Rewards
- Payments: WorkshopPay (Till), Stripe

**Admin:** Mechanics, Service Advisors, Users, Schedule, Company Settings, Company
Lists, Price Matrix, Messages, Export, Import, QuickBooks Export.

Which parts-supplier integrations the shop actually uses is still unknown. Check before
deciding which ones the new system needs.

---

## 4. Internal data model (from API responses, field names only)

### Job = invoice

One `invoice` record carries the whole job lifecycle. Notable fields:

- **Identity and type:** `invoice_number`, `job_card_number`, `invoice_type`,
  `invoice_status`, `quote_id`, `voided`, `refunded`, `internal_invoice`, `is_rework`,
  `split_from_invoice_id`
- **Workflow:** `job_status`, `job_status_comment`, `work_in_progress`,
  `assigned_service_adviser_id`, `follow_up_date`, `follow_up_comment`, `loan_car_id`,
  `inspection_id`
- **Money:** `subtotal`, `gst`, `total`, `unrounded_total`, `rounding`, `balance_due`,
  `cost`, `freight`, `discount*` (6 fields), `gst_before_discount`, `price_includes_tax`,
  `tax_rate`, `deposits_total`, `applied_credit_amount`, `credit_balance`
- **Labour totals:** `total_labour_hours_worked`, `total_labour_hours_charged`,
  `total_labour_subtotal_charged`, `total_labour_cost`
- **Accounting sync:** `xero_id`, `needs_xero_sync`, `xero_sync_status`,
  `cash_payment_xero_id`, `xero_refund_id`, plus equivalents for MYOB, QBO and Sage
- **Notes:** `note`, `job_card_note`, `customer_order_number`, `odometer`

The money fields confirm the plan's rule: **carry stored totals verbatim.** There are
separate `rounding`, `unrounded_total`, discount-on-tax and tax-inclusive flags.
Re-deriving totals would not reproduce them.

### Job statuses (9)

| Code | Status |
|---|---|
| B | Booked In |
| W | Work In Progress |
| P | Waiting For Parts |
| C | Job Complete |
| N | Customer Notified |
| A | Complete – Awaiting Finalise |
| F | Finalised |
| I | Inspection In Progress |
| U | Waiting For User Approval |

Transaction Centre filters: Quote, Open Invoices, WorkshopPay Outstanding, Credits, All.

### Customer

- Name, company name, type (Company or Individual)
- Street address, plus a separate postal address
- Up to 3 contacts, each with name, phone, mobile, email and position
- Phone, mobile, email, preferred contact method (Email / SMS / Document / None = opt out)
- Cash or account, payment terms, account limit, balance, credit balance
- Price level 1–4, discount %, markup %, hourly rate, tax-free flag, price matrix
- Customer source, notes, ABN (`government_id`)
- `xero_id`, `xero_display_name`, `xero_sync_status`
- `archived` and `deleted` flags

### Vehicle

- **Rego** (`plate_number`, max 10 characters) plus `plate_state`
- **VIN** (max 20), chassis, engine number and code
- Make, model, model code, series, submodel, year, build date, body type, colour,
  transmission, drive type, fuel type, cylinders, litres
- **Service data:** `last_service`, `next_service`, `service_interval`, `odometer`,
  `last_in_date`, `plate_renewal_date`, plus reminder-sent flags (`service_reminder_sent`,
  `plate_renewal_reminder_sent`)
- Radio PIN, key code, tyre size, fleet code, notes
- **Not needed here:** marine, trailer, multi-engine and vehicle-sales fields (about 80
  fields). Skip unless the shop sells vehicles.

The **service reminder data lives on the vehicle record**, and it's in the import
schema, so the Vehicles export very likely includes it. Verify this first when the
export is pulled.

### Products (labour is a product)

Product types: **S** stock/part, **J** labour, **W** consumable, **X** accessories,
**T** tyre, **A** sublet.

Fields: item code, descriptions, brand, quantity on hand, cost (4 decimal places),
retail price plus price levels 2–4, GST-free flag, location, min/max stock, product
group, tags, and default labour quantity. Bundles (BOM) group products into kits.

### History lines (invoice line items)

Line sequence, item code, description ×2, quantity sold, unit price, **unit GST**,
line amount, line cost, comment.

---

## 5. Xero

- **Connected:** one tenant, with the chart of accounts and 6 tax rates synced.
- Invoices store `xero_id`, `needs_xero_sync`, `xero_sync_status`,
  `cash_payment_xero_id` and `xero_refund_id`. Customers store `xero_id`.
- **This matters at cutover.** These IDs are how we enforce "never re-push an invoice
  that's already in Xero" and "match existing Xero contacts". They need to come across
  in the migration, so check whether the CSV export includes them. If not, the API does.
- No tracking categories are in use.

### Current mapping (read from WS → Integrations → Xero, 2026-11-07)

| Setting | Xero account / tax type |
|---|---|
| Labour, stock, consumable, accessories, tyres, sublet sales | **200 – Sales** (all the same) |
| Freight sales | 209 – WS – Freight Revenue |
| Credits (credit notes) | 200 – Sales |
| Credit refunds | 11100 – Business Trans Acct |
| Customer deposits | *(not set)* |
| Customer payments | **11100 – Business Trans Acct** (default payment type: Debit Card) |
| Supplier invoices and supplier credits | 310 – Cost of Goods Sold |
| Freight purchases | 425 – Freight & Courier |
| Supplier payments | 11100 – Business Trans Acct |
| Sales tax type | GST on Income (OUTPUT, 10%) |
| Purchases tax type | **GST Free Income (EXEMPTOUTPUT)** ⚠️ |
| Default for imported customers | Cash |

Xero tax rates available: GST on Income, GST on Expenses, GST Free Income, GST Free
Expenses, GST on Imports, BAS Excluded.

**What this means for the new system:**

- **v1 sync is simple.** Every sales line goes to 200, except freight, which goes to 209.
  There's no labour/parts split to replicate.
- **WS pushes customer payments into Xero** against the bank account (11100), and they're
  then matched against the bank feed. So the new system must push payments too, not
  just invoices, unless the accountant wants to change the process. This **revises the
  PLAN.md §5b assumption** of invoices and contacts only.
- **The purchases tax type looks wrong.** Supplier bills would normally use "GST on
  Expenses" so GST credits get claimed. However, **the Supplier Invoices list in WS is
  empty**, so bills aren't entered in WS and this setting probably never fires. Bills are
  likely entered directly in Xero or through another tool. Still worth mentioning to the
  accountant. It isn't tax advice, just a setting that looks off.
- Supplier invoices are out of scope for v1, since the shop doesn't use them in WS.

### Questions for the accountant (5 minutes)

1. All sales go to one account (200). Do you want labour and parts split in the new system?
2. Payments are pushed from WS to the bank account and matched in reconciliation.
   Keep it that way?
3. Supplier bills: where are they entered? (Not in WS.) Is the "GST Free Income"
   purchases setting in WS intentional?
4. Are you OK with a new system pushing invoices and payments from a cutover date?

### Not verified

- Whether **finalised** invoices carry `xero_id`. The open-invoices list (50 checked) has
  none, which is expected because sync happens on finalise. Check this in the export or
  in Xero.

---

## 6. Data quality flags

- **178 open jobs.** A healthy workshop has maybe 10–30 genuinely open at a time. Most
  are likely stale quotes or jobs never finalised. Decide what happens to them before
  cutover: finalise, void, or migrate as closed history.
- **Job statuses look unused.** Of the 50 most recent open invoices, 47 are still
  "Booked In", with the oldest from January 2026. The shop likely invoices without ever
  moving a job through the statuses. If that's confirmed, the new system can start with
  2–3 statuses instead of 9. Ask how jobs are tracked on the floor.
- **Currently open:** 2 open bookings and 2 unassigned bookings. 25 service reminders
  are due this month.

---

## 7. Technical notes (for extraction, if needed)

- Single-page app (AngularJS/Angular hybrid). The REST API is at
  `api.workshopsoftware.com.au` and uses cookie-session auth. Some responses are
  prefixed `data: ` before the JSON.
- Deep links fail on a cold load. Always enter via `https://my.workshopsoftware.com.au/`.
- Paged list endpoints exist, e.g. `filters/*/customers/{offset}/{limit}/{sort}/asc/false`
  and `job_center/*/{offset}/{limit}/.../invoice.post_date/desc`.
- **If the exports leave gaps, scripting against these JSON endpoints from your logged-in
  session is far more reliable than scraping the screens with Playwright.** The ToS
  caveat still applies, so treat it as Plan B for the gaps only.

---

## Appendix: vendor import schema

Source: `GET /imports/our_column_details/{entity}`. Constraints are abbreviated. "Fix It"
is the vendor's import-cleanup tooling and isn't relevant to us.

### customers (47)
`imported_id` · `first_name` (50, required without company) · `last_name` (50) ·
`company_name` (100, required without names) · `customer_type` (C/I) · `address1/2` (50) ·
`suburb` (30) · `state` (code, e.g. NSW) · `postcode` (10) · `postal_address1/2`,
`postal_suburb`, `postal_state`, `postal_postcode` · `cash_or_account` (C/A) ·
contacts ×3: `contact[ |1|2]_first/last` (50), `_phone` (30, digits only), `_email`
(255), `_position` · `phone`, `mobile`, `fax` (30, digits only) · `email` · `web` ·
`note` · `customer_source` (from Company Lists) · `tax_free` (bool) ·
`preferred_contact_method` (EMAIL/SMS/DOCUMENT/NONE) · `price_type` (1–4) ·
`discount_percent`, `markup_percent`, `hourly_rate` (2dp) · `customer_limited` (bool) ·
`default_payment_terms` · `government_id` (ABN)

### vehicles (77, core fields shown)
`imported_customer_id` · `plate_number` (required, 10) · `plate_state` · `make`,
`model` (40) · `model_code`, `model_series` (30) · `body_type` (required, vendor list) ·
`color` (20) · `vin` (20) · `engine_number` (20) · `engine_code` · `transmission`
(required, vendor list) · `air_conditioner` (bool) · `cylinders` · `litres` (4) ·
`build_date`, `production_date` (mm/yyyy) · `plate_renewal_date`, `last_in_date`,
`last_service`, `next_service`, `warrant_of_fitness_date` (dd/mm/yyyy) ·
`service_interval` (2) · `next_service_hours` · `odometer` · `note` · `fuel_induction`
· `fuel_type` · `tare_mass` · `seating_capacity` · `fleet_code` (20) · `imported_id` ·
`vehicle_hours` · `radio_pin` · `tyre_size` · `key_code` · `drive_type`.
Omitted: marine (6), trailer (5) and engines 2–4 (about 25 fields).

### vendors / suppliers (26)
`company_name` (required, 100) · `imported_id` · address fields · 2 contacts (name,
phone, email, position) · `phone`, `fax`, `mobile`, `email`, `web` · `note` ·
`default_payment_terms` · `vendor_account_number` · `government_id`

### products (24)
`item_code` (required, 100) · `imported_vendor_id` · `description`, `description2`
(255) · `brand` (40) · `product_type` (S/J/W/X/T/A) · `quantity_on_hand` (2dp) ·
`dont_update_quantity` · `retail_price`, `price2–4` (2dp) · `cost` excl. tax (4dp) ·
`gst_free` · `service` · `location` (10) · `comment` · `job_card_comment` ·
`searchable_tags` · `imported_id` · `product_group_name` · `minimum`, `maximum` ·
`default_labour_quantity`

### vehicle_histories — invoice headers (16)
`plate_number` · `imported_id` · `imported_vehicle_id` · `description` · `post_date`
(dd/mm/yyyy) · `invoice_number` (20) · `make`, `model` (20) · `full_name` (customer,
100) · `odometer` · `invoice_total`, `invoice_tax_total` (2dp) · `is_internal` ·
`comment` · `job_card_comment` · `follow_up_comment`

### vehicle_history_items — invoice lines (13)
`imported_history_id` · `imported_id` · `line_seq` · `item_code` (50) · `item_desc`,
`item_desc2` (255) · `sell_qty` · `line_amount`, `line_cost`, `unit_price`,
`unit_gst` (2dp) · `comment` · `job_card_comment`

### bom_header / bom_items — bundles (20 / 10)
Header: the same fields as products, plus bundle cost. Items: `imported_product_id`,
`imported_bom_parent_id`, `quantity`, `price`, `unit_cost`, `line_total`,
`description`, `product_item_code`, `product_type`.

### product_serial_numbers (2)
`product_id` · `serial_number`
