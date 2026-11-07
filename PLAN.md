# Workshop Software → in-house system

Planning doc. No code yet.

Vendor: Workshop Software (workshopsoftware.com) — AU garage management SaaS.
Goal: move the business onto its own system and stop paying/depending on them.

---

## 1. Framing: this is a data migration with an app attached

The app is the easy half. The half that kills these projects is getting 5+ years of
customer/vehicle/job/invoice history out in a usable shape, before the vendor
relationship ends.

Order of operations:

1. Get the data out (or prove you can).
2. Profile what came out — the real schema is whatever their export gives you, not
   whatever we'd design on a whiteboard.
3. Build the 4 screens the shop touches hourly.
4. Cut over on a quiet Monday.

~~Do not design the schema first.~~ **Revised 2026-11-07:** a *draft* schema built
from the vendor's import schema (`docs/ws-analysis.md`) is fine to build and prototype
against using fake data. The export confirms or corrects it before anything goes live.
The build order lives in `AGENTS.md` §5.

---

## 2. Data extraction — the critical path

### Step 0: self-serve exports (found 2026-11-07, do this first)

The account has built-in exports, so you don't need a ticket for the core data:
Actions → Export (customers, vehicles, suppliers, products, history headers and lines)
and Actions → QuickBooks Export (invoices, payments, credits, supplier invoices). Full
details and the gaps are in `docs/ws-analysis.md` §2. Step 1 below now only covers what
those exports miss.

### Step 1: ask the vendor for the gaps

Raise a support ticket for what the self-serve exports don't cover: bookings,
inspections with photos, SMS history, and Xero IDs if they're missing. Reasons to ask
rather than scrape:

- It's free and takes one email.
- Scraping a SaaS you're currently paying is usually a ToS breach. Avoid if a ticket works.
- AU vendors generally will provide it, particularly if cancellation is on the table.
  Don't lead with "we're leaving" if it jeopardises goodwill — "we need a full backup
  for our records" is true and sufficient.

Ask specifically for the things exports usually omit: **attachments, service reminder
due dates, and deferred/declined work notes.** (See §4.)

### Step 2: Playwright, only if Step 1 fails or comes back partial

Legitimate for your own data in your own account, but treat as Plan B. It's slow, it
breaks when they ship UI changes, and attachments are painful at volume.

Scope if we go there: authenticated session → paginate each list view → pull detail
pages → parse to JSONL → load to Postgres. Budget days, not hours, mostly for
attachments and rate-limiting.

### Entities that must come out

| Entity | Fields that actually matter | Notes |
|---|---|---|
| Customers | name, phone(s), email, address, ABN, account terms | Phone is the real search key at the counter |
| Vehicles | **VIN**, **rego**, make/model/year, engine, odometer history, customer link | VIN = stable key, rego = what staff type. Need both. |
| Jobs / job cards | date, vehicle, status, labour lines, parts lines, tech assigned, notes | Notes are free text and hold the gold (§4) |
| Invoices | number, date, line items, **stored** subtotal/GST/total, payments, balance | Carry stored totals. Do not recompute. (§4) |
| Stock / parts | part no, supplier code, description, cost, sell, qty on hand | Usually the dirtiest data. Audit before trusting. |
| Suppliers | name, contact, account no, orders history | |
| Service reminders | vehicle, service type, **due date / due odo**, last sent | Revenue engine. (§4) |
| Attachments | inspection photos, signed authorisations | Legally relevant, hardest to export |
| Users / techs | names, labour rates, hours logged | |

---

## 3. Minimum viable replacement

The shop does not need 14 features on day one. It needs:

1. **Booking diary** — day/week view, drag a job to a slot, assign a tech.
2. **Job card** — vehicle + customer, labour lines, parts lines, status, notes,
   last-visit history visible.
3. **Invoice** — from job card, one click, GST correct, record payment.
4. **Search** — rego or phone number, instant, returns customer + vehicle + history.

Everything else (SMS automations, DVI inspections, loan cars, technician productivity
reports, stock ordering) is phase 2 and gets built when its absence actually hurts.

**The real project risk is the booking diary.** It's where staff live all day. If it's
slower or clumsier than what they have now, they will go back to paper and the project
dies. Budget disproportionate effort there and watch someone use it before declaring
it done.

---

## 4. Traps

Listed because each one has sunk a migration like this.

- **Service reminders.** A large share of bookings come from "your car is due" prompts.
  If due-dates don't migrate, bookings quietly drop ~a month later and nobody connects
  it to the migration. Verify this data exists in the export before anything else.
- **Historical GST.** Invoices are financial records (ATO: keep 5 years). Carry the
  stored totals across verbatim. Re-deriving tax from line items will drift by cents and
  break reconciliation with the accountant.
- **Accounting sync duplication.** Invoices already pushed to Xero/QuickBooks must not be
  re-pushed. Need a hard cutover date: everything before it is archive-only, everything
  after syncs from the new system. Keep the vendor's accounting-side IDs if the export has them.
- **Deferred / declined work.** "Recommended front pads, customer declined" is a sales
  pipeline, not a note. Usually buried in free-text job notes. Worth parsing out.
- **SMS sender number.** If reminders currently send from the vendor's number, after
  cutover customer replies go to a dead number. Needs its own plan: own number, warmed,
  and customers told.
- **Rego changes.** Plates transfer and get personalised. Key on VIN, index on rego,
  keep rego history rather than overwriting.
- **Open jobs at cutover.** There will be cars on hoists mid-job. Plan a freeze:
  no new jobs in the old system from Friday close, final delta export, open Monday
  on the new one. Never big-bang mid-week.
- **Stock may be fiction.** Many shops' on-hand quantities are wrong. Check whether the
  business genuinely uses stock control before building inventory at all.
- **Backups are now your problem.** Today the vendor loses sleep over this; after cutover
  you do. If the database goes, the business loses its financial and service records.
  Non-negotiable before go-live: point-in-time recovery enabled (a paid Supabase add-on),
  *plus* a scheduled `pg_dump` to storage you control separately, *plus* one tested
  restore. An untested backup is not a backup.

---

## 5. Stack — Vercel + Supabase

- **Supabase** — Postgres (invoices need relational integrity), auth, and file storage for
  inspection photos in one service. Already wired up here.
- **Next.js on Vercel** — already in that ecosystem. Vercel Cron covers the nightly
  service-reminder job.
- **Twilio or similar for SMS** — third vendor, unavoidable, neither of the above sends texts.
- **No mobile app.** Responsive web covers techs on the floor. Native only if proven necessary.

Thin deliberately. Boring stack, the interesting problems are all in the data.

### Is that sufficient?

Yes, with room to spare. Scale is not the issue here and won't become one:

- A workshop runs maybe 20–60 jobs a week. Five years of history is on the order of
  ~15k jobs, ~50k invoice lines, a few thousand customers and vehicles. That is a
  small Postgres database by any measure.
- Concurrency is single digits — counter staff plus techs. Not a load problem.
- Total cost lands far below the Workshop Software subscription even on paid tiers of
  both. (Check current pricing when it matters; don't plan off remembered figures.)

The honest caveats, none of which are about capacity:

- **Backups become your job.** This is the single real regression versus paying a SaaS,
  and the thing to get right before go-live. See §4.
- **Still cloud-dependent.** No internet, no invoicing — but that's equally true of
  Workshop Software today, so it's not a regression. If the shop's connection is flaky,
  the fix is a 4G backup, not a different architecture.
- **Two vendors instead of one, but portable.** Supabase is plain Postgres: `pg_dump`
  and it moves. That portability is the entire point, and it's exactly what you don't
  have right now.

What would change this answer: multi-site with tens of concurrent users, or hard offline
operation as a requirement. Neither applies.

---

## 5b. Xero integration

Difficulty: moderate. A basic invoice push takes a day or two. Making it reliable takes
about a week. Most of the work is edge cases, not the API itself.

**Scope for v1: push invoices, contacts and customer payments.** (Revised 2026-11-07.)
WS currently pushes payments to Xero against the bank account (11100), and they're
matched in reconciliation, so the new system has to keep doing that. All sales lines
map to 200 – Sales and freight to 209, so the mapping is simple. Current mapping and
questions for the accountant are in `docs/ws-analysis.md` §5.

**Auth: probably a Custom Connection.** This is a single business connecting to its own
Xero org, so it doesn't need a public OAuth app. Xero's Custom Connections are
machine-to-machine (client credentials), with no user login and no refresh tokens to
expire. They cost a monthly fee and aren't offered in every region. Check current
availability and pricing, since Xero has been changing developer pricing. The fallback
is standard OAuth 2.0. Its refresh tokens are single-use and rotate, and they expire if
unused for about 60 days. That's the classic way these integrations silently break.

**Where the effort actually goes:**

- **No double-posting.** Store the Xero InvoiceID against each invoice. Send your
  invoice number as the reference. Treat every push as retryable and idempotent.
  This matters most at cutover (§4): anything Workshop Software already synced must
  never be pushed again.
- **Contact matching.** Customers already exist in Xero from the old sync. Match on
  existing contacts by email, phone or name rather than creating duplicates. Store the
  Xero ContactID once matched.
- **Totals must match to the cent.** Choose tax-inclusive or tax-exclusive line amounts
  and compute GST the same way Xero does, or a 1c rounding mismatch shows up on
  every reconciliation.
- **Account codes and tax types.** Map labour, parts and sublet to the right Xero account
  codes and GST types. Get the mapping from the accountant, not from guesswork.
- **Edits after sync.** Change a synced invoice by voiding it or issuing a credit note,
  never by quietly editing it. Paid or reconciled invoices are locked in Xero.
- **Failure visibility.** Keep a sync queue with a status per invoice and a visible
  "failed to sync" list for the counter. A silent sync failure means the books are
  quietly wrong.

Rate limits (about 60 calls/minute per org) are irrelevant at workshop volume.

---

## 6. Open questions

1. **Admin access** — do you have owner/admin on the Workshop Software account, and has an
   export been requested yet?
2. **Contract end date** — this sets the real deadline for extraction.
3. **Accounting** — Xero, QuickBooks, or MyOB, and who reconciles it?
4. **Headcount** — how many staff and techs will use it daily? Changes the auth/roles story.
5. **Stock** — does the business actually use inventory control, or is it ordered per job?
6. **SMS volume** — roughly how many reminders go out a month?
7. **History depth** — migrate everything, or last N years live + older as cold archive?
