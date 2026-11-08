# WS export profile (2026-11-08)

Aggregates only, from `scripts/profile-exports.py` and a linkage check. No customer
details. The export files live in `exports/` (gitignored) and were taken 2026-11-07.

## What came out

| File | Rows | Notes |
|---|---|---|
| customers | 2,443 | 1,839 individuals, 604 companies. 19 account customers. |
| vehicles | 2,544 | 99% Victorian plates. |
| invoices (headers) | 5,332 | Oct 2021 → 7 Nov 2026. 5,280 invoices, 43 quotes, 9 credit notes. |
| invoice items (lines) | 22,311 | 22,307 match an invoice by job card number. |
| products | 777 | Labour, parts, consumables, tyres, sublet. |
| suppliers | 137 | Out of scope for v1. |

Invoices per year: 2021 120 · 2022 846 · 2023 1,344 · 2024 1,199 · 2025 993 · 2026 830.
Stored totals across all invoices: subtotal $2,454,140.81, GST $245,062.42, total
$2,697,965.06.

## Good news

- **Service reminders came out.** 1,102 vehicles have a next-service date (up to May
  2027); the interval is 6 (months) for every vehicle. This was the biggest trap in
  PLAN §4.
- **`next_service_hours` is really the next-service odometer** (median 9,406 km above
  the current odometer; 86% within 0–20,000 km). Import it as kilometres.
- **Stored totals are coherent.** `subtotal + gst = total` on every invoice except 26,
  and all 26 have a discount. Carry them verbatim, as planned.
- **Job card number is a clean key** for invoices (1 duplicate in 5,332), and links
  lines to invoices.
- **Stock control isn't used**: no product has a positive quantity on hand. Confirms
  leaving stock out.
- Customer extra contacts are essentially unused (under 1%).

## Problems to solve before importing

1. **The exports have no IDs.** No customer ID, no vehicle ID. Vehicles link to customers
   only by display name, and invoices link to vehicles only by rego.
   - 84 customer names are shared by 205 customers → **141 vehicles (5.5%)** can't be
     tied to one customer by name alone.
   - 115 regos appear on more than one vehicle row → **467 invoices** can't be tied to
     one vehicle by rego alone; 352 invoices have no rego at all.
   - 252 invoices can't be tied to one customer by name alone.
2. **Prices include GST.** 5,326 of 5,332 invoices are `price_includes_tax`. Line
   `amount` is GST-inclusive and line `subtotal` is ex-GST. The B3 job card prototype
   labels prices "ex GST" and the B2 line columns assume ex-GST: both need changing, and
   B4b's GST maths must work from GST-inclusive prices.
3. **Duplicate VINs.** 124 VINs are on more than one vehicle row (the same car entered
   twice, or re-registered). The `vin` unique constraint will reject these, so the
   importer must merge them. 33 VINs aren't 17 characters.
4. **Discounts need a column.** 26 invoices only add up with the stored discount
   (`discount_total`), which the B2 schema doesn't have.
5. **Not in these exports:** Xero IDs, payments, bookings. Payments and Xero history
   already live in Xero; the cutover-date rule (never push anything dated before cutover)
   covers re-pushing without Xero IDs. Upcoming bookings at cutover need the vendor or the
   API.

## Category codes seen

- Invoice type: `I` invoice, `Q` quote, `C` credit note.
- Invoice status: `C` 5,087 (closed/finalised), `O` 230 (open: 178 invoices, 43 quotes,
  9 credits; none have an invoice number yet), `P` 15 (meaning unconfirmed).
- Product type: `S` part 10,627 lines, `J` labour 6,319, `W` consumable 4,512, `T` tyre
  686, `A` sublet 167.
- Preferred contact: `EMAIL` 2,253, `SMS` 190.
- Payment terms: `7DAYS`, `CASHONDEL`, `NONE`.
- Data quality: transmission is "Not Applicable" for 96% of vehicles and fuel type is
  mostly blank (low value; import as-is). 2 vehicles have odometers over 1,000,000 km.

## ID pull from the WS API (2026-11-08, user's decision)

Read-only GETs from the logged-in session, paced, allow-listed fields only (no
integration passwords or tokens), saved to `exports/ws-ids-2026-11-08.json`:

| Feed | Records | Notes |
|---|---|---|
| `filters/*/customers/{off}/{lim}/display_name/asc/false` | 2,438 | Has `id`. CSV has 2,443 (5 not in the API list, probably archived). |
| `filters/*/vehicles/{off}/{lim}/plate_number/asc/false` | 2,541 | Has `id` and **`customer_id` on every vehicle**. CSV has 2,544. |
| `job_center/*/{off}/{lim}/*/ALL/*/invoice%252Epost_date/desc` | 230 | **Open only** (178 invoices, 43 quotes, 9 credits) with exact `customer_id` / `vehicle_id`. No Xero IDs on open invoices (expected: set on finalise). |

Finalised invoices aren't in any list feed (per-vehicle history only, about 2,500
requests, so not done). They link through the CSV instead, by rego plus customer name,
against the exact API vehicle→customer links:

- **Invoice → customer: 5,298 of 5,332 exact (99.4%)**, 34 ambiguous.
- **Invoice → vehicle: 4,826 exact**, 352 genuinely no vehicle (counter sales), 154
  ambiguous. Most are one customer with the same car entered twice: 60 of the 124
  duplicate VINs belong to a single customer. Merging duplicate vehicles (VIN key)
  resolves those; the rest go on a short manual review list.
- Ownership changes (same VIN, different customers) become one vehicle; each invoice
  keeps its own historical `customer_id`.

**Update:** the 72 remaining ambiguous invoices were resolved exactly by a targeted lookup
of WS's per-vehicle and per-customer invoice history (about 130 read-only requests). Each
was found exactly once. Result: every invoice links to its customer; 4,981 link to a
vehicle and the other 351 are counter sales.
