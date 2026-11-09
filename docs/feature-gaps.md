# Workshop Software features vs this app (updated 2026-11-09, end of day)

Workshop Software (WS) has about 57 screens (`docs/ws-analysis.md` §3). The plan
(`PLAN.md` §3) deliberately started with the four screens the counter uses every hour:
diary, job card, invoice and search. Everything else waits until its absence hurts.
`AGENTS.md` §4b rules out "full feature parity on day one". This list says what's left so
the UAT with the user's dad can decide what's actually needed before cutover.

The WS look was read in the user's Chrome (layout and palette, read-only). Its features
weren't copied one by one. **Not built** doesn't mean "not planned". It means nobody has
decided yet.

## Built

| WS feature | Here |
|---|---|
| Dashboard, with today / past 7 days / month-to-date sales | `/dashboard` (sales tiles for advisors and admins) |
| Booking diary (day, week, month) | `/diary`, drag to move and reassign, tablet drag |
| Products and labour items: add, edit, deactivate | `/products` |
| Transaction Centre: open jobs, quotes, bookings, invoices, credits, all | `/jobs` tabs |
| Delete test documents before go-live | Developer mode (My account, admins) |
| Job card: lines (product defaults editable per line, edit any open line), status, invoice and job card notes, odometer, last visits | `/jobs/{id}` |
| New job card or quote without a booking (Invoice / Quote type), switch between them | Quick Add, `/jobs/new` |
| Invoicing: finalise, numbering, GST, payments, deposits, void, void and copy, credit notes | `/jobs/{id}` |
| Sales report (by customer, cost, profit, GP%) | `/reports/sales` (matches WS to the cent) |
| Print / PDF: tax invoice, adjustment note, estimate (open job card), quote | `/invoices/{id}/print` |
| Customers, vehicles, rego history, change owner, duplicate checks | `/customers`, `/vehicles` |
| Search: rego, old rego, VIN, name, phone, email, number | header search |
| Service-due list | `/vehicles?due=1` (a list to call from, no automatic reminders) |
| Users (one login each, roles) | `/staff`, `/account` |
| Xero (invoices, contacts, payments) | built, not connected yet (B5) |
| Nightly backups | GitHub Actions to R2 |

## Partly built

| WS feature | What's missing |
|---|---|
| Products | No price levels 2–4 (unused in WS), no stock levels |
| Emailing invoices / quotes | Print → Save as PDF → attach by hand; no email from the app |
| Invoice details | Bank details, payment terms / due date, warranty wording, logo (parked for UAT) |
| Analytics / reports | Sales report only: no other business reports (e.g. takings by payment method, labour/parts split, mechanic productivity), no customer statements |
| Payments | Recorded and tracked; WS payment history not imported (balances are) |

## Not built

| WS feature | Notes |
|---|---|
| Two-way SMS, Communication Centre | Needs an SMS provider (Twilio or similar, in the stack plan) |
| Reminders (service, rego, booking, quote follow-up) | Needs SMS/email first; the service-due list is the manual stopgap |
| Inspections / DVI (templates, photos) | Phase 2 in the plan; photos weren't in any export |
| Mechanics clock on / timesheets | |
| Loan car diary, loan vehicles | Ask whether the shop uses them |
| Suppliers, orders, supplier invoices | WS supplier invoices list is empty: bills aren't entered there |
| Stock take, stock levels | Stock in WS may not be accurate (`PLAN.md` §4) |
| Bundles / kits | Left out of B2 |
| Price matrix, company lists, schedule | |
| Public booking, customer portal, WorkshopWeb, video | |
| Parts supplier links (Burson, Repco, Capricorn, …) | Ask which ones the shop actually uses |
| Rego lookup, HaynesPro data, vehicle visuals | Paid data services |
| Card payments (WorkshopPay, Stripe) | Payments are recorded, not taken |
| Marketing (MailChimp, Podium, rewards) | |
| MYOB / QuickBooks | Not used: the shop is on Xero |

## Questions for UAT (one pass through WS with the user's dad)

For each "Not built" row: used daily, sometimes, or never? Daily → before cutover.
Sometimes → after cutover. Never → drop.
