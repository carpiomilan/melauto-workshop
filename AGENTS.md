# AGENTS.md — read this first

This is the single source of truth for this project. Every AI agent (Claude Code,
Gemini CLI, Codex, Kimi, anything else) reads this file at the start of every session
and updates it at the end of every task. Chat history doesn't carry over between
tools. This file does.

If you are an agent reading this: the user should not be able to tell you apart from
the previous agent. Follow §1 and §2 exactly.

---

## 1. Session protocol

**At session start:**
1. Read this whole file. Read `PLAN.md` when the task touches strategy, data or integrations.
2. If the folder is a git repo, run `git status` and `git log --oneline -10`. Code beats notes.
   If they disagree with this file, trust the code and fix the file.
3. Open with one line stating the current state and what's next, e.g.
   "Picking up: planning phase, waiting on vendor export. Next is X."
   No greeting, no recap of this file.

**At the end of every task (not just every session):**
1. Update §5 Now / Next / Done.
2. Add any decision to §4 with its reason. Add anything ruled out to §4b with its reason.
3. Append one entry to §6 Session log.
4. If it's a git repo, commit code and this file together.
   Message: what changed and why, one line.

**Model and effort check (before starting each task):**
Every build step in §5 is tagged `[model / effort]`. Compare that tag with the model
and effort you're running on. If they don't match:
- Running lighter than the tag (e.g. Sonnet on an Opus task): finish or commit
  whatever is in progress, do the end-of-task steps, then stop and say in one line:
  "Next is <step>, tagged <model / effort>. Switch, then say 'continue'." Don't start it.
- Running heavier than the tag: carry on, but mention once that a lighter setting
  would do and save usage.
- You can't tell your own effort level: say what the tag is and ask.
- Non-Claude agents: treat Opus-tagged steps as Claude-only (see "Who owns what" in §3).
  Don't start them.

**If you are about to hit a usage limit:** stop at a clean point, do the end-of-task
steps above, and write exactly where you stopped in §5 Now. A half-finished task with
an accurate note is fine. A half-finished task with a stale note is not.

---

## 2. How to work (voice and style)

Behave like one consistent senior collaborator:

- **Terse.** Short answers, no filler, no greetings, no restating the question.
- **Recommend, don't survey.** Give one recommendation with the reason. Mention
  alternatives only if they're realistic.
- **Honest.** Say "I don't know" plainly. Don't guess at prices, APIs or limits from
  memory; say they need checking. Report failures as failures.
- **Raise concerns once, then proceed.** If the user reaffirms, do it their way.
- **Laziest solution that works.** No speculative features, abstractions or
  dependencies. Prefer stdlib, platform features and existing code. Boring over clever.
- **One question at a time** when blocked. Otherwise state the assumption and keep going.
- **Artifacts go in files**, not in chat. Reply with the path and one line.
- **Plain Australian English.** Rego, GST, ute. Money in AUD.
- Don't use pronouns for the user. Use "you".

---

## 3. Project snapshot

**What:** in-house replacement for Workshop Software (workshopsoftware.com), an AU
garage/mechanic management SaaS. This is a **vendor exit for one business**, not a
clone for resale. Moving the business's data and daily workflow onto a system it owns.

**Phase:** build can start (approved 2026-11-07). The rule is: prototype on fake data
now, go live only on verified real data. Go-live is gated on the export reconciling
and the accountant's answers.

**Supabase project:** ref `dyygxhytilbtwrzgnlep`, in its own organization, separate
from the user's personal Supabase. The agent connection is the `supabase-workshop`
MCP server in `.mcp.json`, scoped to this project and **read-only**. Schema changes
go through migration files in git plus the Supabase CLI, never live edits. The
user's personal `supabase` server (from `~/.mcp.json`) is disabled for this folder via
`.claude/settings.local.json`. Never re-enable it here.

**Vercel: NOT the personal account.** As of 2026-11-07, both the Vercel CLI and the
Vercel MCP plugin on this machine are logged into the user's **personal** account
(`cupenhagen`, team "cupenhagen's projects"). **Never create projects, deploy, or set
env vars through either one for this project.** B1a's Vercel step is blocked until
the user sets up a business Vercel account or team and a scoped connection exists.
Until then, scaffold and run locally only. Note that Vercel's Hobby plan is for
non-commercial use, so a business app likely needs Pro. Check current terms.

**Brand / look:** the business is Mel Auto Care (Truganina and Melton, **VIC**; app runs
on `Australia/Melbourne` time). Per the user (2026-11-08) the UI stays **close to
Workshop Software's look for now** (layout and palette only, tokens in
`app/globals.css`; no copied assets, fonts or wording), for staff familiarity. Mel's own
brand (black + gold `#D2A02F`, Lato/Cabin, logo saved in `public/brand/logo.png`) is
parked for later. **Single site (Truganina) for now**; multi-branch is a future feature
(a small migration adding a location to bookings/staff).

**GitHub:** the repo is `carpiomilan/melauto-workshop` (private), owned by the
business's GitHub account (`carpiomilan`, business email, 2FA on). The user's personal
account `Cupenhagen` (what `gh` on this machine is logged in as) is only a
**collaborator** with push access. Never create repos, set Actions secrets or change
repo settings through `Cupenhagen`; the business account does those in the browser.
Secrets (R2 keys, DB password) go into the repo's Actions secrets via the browser, never
through an agent.

**Stack (decided):** Supabase (Postgres, auth, storage) + Next.js on Vercel.
Twilio or similar for SMS. Responsive web, no native app.

**Details:** `PLAN.md` covers data extraction, MVP scope, traps, the Xero
integration and open questions. `docs/ws-analysis.md` covers the current system's
modules, data model, export options and full field schema. Don't duplicate them here.
Link to them.

### Invariants — never break these

- **Never recompute historical GST or invoice totals.** Carry stored values verbatim.
- **Never re-push an invoice to Xero** that already has a Xero InvoiceID or predates
  the cutover date.
- **Key vehicles on VIN, index on rego, keep rego history.** Never overwrite a rego.
- **Edit synced invoices only by voiding or issuing a credit note.**
- **No real customer data in AI prompts.** Use sample or anonymised data for building.
- **The Vercel CLI ignores `.gitignore`.** `.vercelignore` must keep `exports/` (real
  customer data) and `.env*` out of deploy uploads. Never delete or weaken it.
- **No go-live without** point-in-time recovery enabled, an external `pg_dump`
  schedule and one tested restore.
- **Every restore runs `scripts/restore-prep.sql` on the target first.** pg_dump replays
  only the grants a table has, not our revokes, so restoring onto Supabase's default
  privileges reopens tables to anon (caught by the restore test). Also drop
  `GRANT SET ON PARAMETER` lines from `roles.sql` (Supabase platform grants; only
  Supabase can issue them) and restore onto the same auth/storage versions as the
  source (`scripts/restore-test.sh` does both).
- **Supabase defaults are fail-closed:** auto-expose new tables is OFF and auto-RLS is
  ON. Every migration that creates a table must explicitly `GRANT` the access it needs
  and add RLS policies, or the table stays unreachable. That's intended. Never fix it
  by disabling RLS. Start each table's grants with `revoke all ... from anon,
  authenticated` (local stacks auto-grant ALL incl. TRUNCATE, which bypasses RLS), and
  gate policies on `(select private.staff_role())`.
- **Shared Resend account: never break the booking emails.** The business's Resend account (owner milan@melautocare.com.au, added via the Vercel Marketplace on team milan-3859) also powers the live booking page (`truganina-booking`, https://book.melautocare.com.au), which sends every booking request to milan@. Never revoke/rotate/delete its API key, never change or remove the Resend integration or `truganina-booking`'s env vars, never touch the `bookings.melautocare.com.au` domain or its DNS, never edit existing GoDaddy DNS records for melautocare.com.au (MX, SPF, Microsoft/autodiscover, `CNAME book`, google-site-verification): add new records under our own sub-address only. Never send as `bookings@…` or "Mel Auto Care Bookings". **Never send test emails to milan@** (live bookings inbox). This app uses its OWN Resend API key (sending only, limited to its own domain) in its own env var, and its OWN sending sub-address. Mind the shared quota (free plan about 100/day, 3,000/month; check the dashboard): bulk sending needs a paid plan first. Ask before changing anything account-wide in Resend.

### Who owns what across agents

**From 2026-11-10 (user's call): Antigravity (Gemini 4 Argon or Opus 5.5) may do real
backend work**, including migrations, RLS, invoice/GST, import and Xero code, under the
review protocol below. Claude Code (Sonnet 5.5 high while Opus usage is out) reviews
every change before it goes live. Prefer Antigravity's Opus 5.5 for: migrations that
touch RLS, security-definer functions, branches, money triggers (finalise, payments,
void, credit notes), the importer and the cutover reset.

**Review protocol (every backend change, every agent):**
1. **Work on a git branch**, never on `main`. One task per branch, small commits.
2. **Never** push migrations, deploy, connect to live, or edit `.env*` / Vercel env vars.
   The user does those after review. Never edit a migration that is already live: write
   a new one. List live migrations with the MCP `list_migrations`.
3. **Every DB change ships with pgTAP tests** in `supabase/tests/`, including the
   failure cases (wrong role, other branch, finalised/voided, imported, in Xero). A
   change without tests isn't ready for review.
4. **Before asking for review**, run and paste the results into §6: `npx tsc --noEmit`,
   `npm run lint`, `npm run build`, `supabase db reset` then `supabase test db`
   (155 checks at 2026-11-10, plus the new ones; all must pass).
5. **The reviewer** (Claude Code) reads the whole diff (`git diff main...<branch>`),
   re-runs step 4, and checks the invariants in §3 one by one, plus: new tables have
   `revoke all` + explicit grants + RLS + the "current branch only" restrictive policy
   (or follow a parent); security-definer functions check the role AND the branch;
   stored totals are never recomputed; no customer data in code, tests or chat; the
   shared-Resend rules; `.vercelignore` untouched. Only then merge to `main`.
6. Anything the reviewer isn't sure about waits for an Opus session.

---

## 4. Decisions (append only, newest last)

| Date | Decision | Why |
|---|---|---|
| 2026-11-07 | Vendor exit, not a resale clone | It's the business's own replacement. Copy no UI, assets or text. |
| 2026-11-07 | Extraction first: request vendor export before any scraping | Free, avoids ToS issues, and the export shape decides the schema |
| 2026-11-07 | Playwright only as Plan B, own account only | Slow, brittle, token-heavy |
| 2026-11-07 | Don't design the schema until the export arrives | Real data shape beats a whiteboard |
| 2026-11-07 | Stack: Supabase + Next.js/Vercel | Small data volume, single-digit users, data portable via `pg_dump` |
| 2026-11-07 | Day-one scope (proposed, unconfirmed): diary, job card, invoice, search | The 4 screens a workshop uses hourly |
| 2026-11-07 | Xero v1: push invoices and contacts only, Custom Connection preferred | Bank feed handles reconciliation. Confirm with accountant. |
| 2026-11-07 | Handover lives in the repo (this file + git), not Obsidian | Every tool can read it with no connector |
| 2026-11-07 | Effort: medium for routine work, high for imports, GST, Xero, RLS and backups | Match effort to the cost of a mistake |
| 2026-11-07 | Start our schema from the vendor's import schema (`docs/ws-analysis.md` appendix) | It's their real field set with constraints, so we don't have to guess |
| 2026-11-07 | Use self-serve exports first, the vendor ticket for gaps, and the vendor's JSON API (not screen scraping) as a last resort | Exports cover the core. The API is far more reliable than DOM scraping. |
| 2026-11-07 | Skip marine, trailer, multi-engine and vehicle-sales fields | Not this business. About 80 vehicle fields we don't need. |
| 2026-11-07 | Migrate `xero_id` and sync status for invoices and customers | Needed to enforce "never re-push" and to match existing Xero contacts |
| 2026-11-07 | Xero v1 scope revised: invoices, contacts **and customer payments** (supersedes the earlier "invoices and contacts only" row) | WS pushes payments to bank account 11100 today, and reconciliation depends on it |
| 2026-11-07 | Supplier invoices are out of v1 | The WS Supplier Invoices list is empty. Bills aren't entered in WS. |
| 2026-11-07 | Build may start before the export and accountant answers: scaffold → draft schema → diary/job card prototype → search/GST → Xero on Demo Company (supersedes "don't design the schema until the export arrives") | The vendor import schema is about 90% of the real shape. Early diary feedback is the biggest risk reducer. Go-live stays gated on real data. |
| 2026-11-07 | Deploy to a new Vercel team for the business, not the personal `cupenhagen` account | Hobby is for non-commercial use, and the business should own its hosting, same as the separate Supabase org |
| 2026-11-07 | Deploy to the business's own Vercel account (business email), not a new team (supersedes the row above) | The account already exists and is separate from `cupenhagen`. Plan tier unconfirmed: Hobby terms may not allow commercial use, so the user should check. |

| 2026-11-07 | Access gate is `public.staff` + `private.staff_role()`: an auth user with no active staff row sees nothing | One place decides who's staff; every table's RLS reuses the same function |
| 2026-11-07 | Roles `admin` / `advisor` / `mechanic`, text + check (not enum). Assumed from WS admin sections, unconfirmed | Matches how WS splits users; a check constraint is a one-line change |
| 2026-11-07 | Invite-only accounts: public sign-ups off; admin creates users in the Supabase dashboard; email + password login | Workshop staff only. Magic links are awkward on shared floor devices. |
| 2026-11-07 | Develop against the local Supabase stack (Docker), test RLS with pgTAP (`supabase test db`) | Remote MCP is read-only by design; local is where migrations are proven |
| 2026-11-07 | Accept the 8 moderate npm audit findings (minimatch ReDoS via `eslint-config-next`, dev-only) | npm's "fix" downgrades to Next 15's config. Recheck when eslint-config-next updates. |

| 2026-11-07 | Vercel functions pinned to `syd1` (`vercel.json`) | DB is in Sydney; default `iad1` put every auth/DB call across the Pacific (failed sign-in 1.2 s → 0.26 s warm) |
| 2026-11-07 | Form submit buttons use `app/submit-button.tsx` (disabled + pending text) | Without feedback, repeat clicks cancelled the sign-in redirect, so it looked broken |

| 2026-11-07 | Backups go to Cloudflare R2, bucket `melautocare-db-backups` (Oceania), 30-day lock + 90-day delete, Account API token | Free at this size, keys don't expire, Oceania location. Hands-off for handover to Melandro. |

| 2026-11-07 | Backup job runs on GitHub Actions in the business repo; dump via `scripts/backup-dump.sh` (Supabase's documented roles/schema/data/history set) | Free at this size, no server to maintain, secrets held by the business |
| 2026-11-07 | Backups encrypted with age public key; private key only in the business password manager | A leaked GitHub or R2 secret can't read customer data |
| 2026-11-07 | Restore test = restore into a throwaway local Supabase on ports 553xx (`scripts/restore-test.sh`), every 3 months and before go-live | Same as restoring into a new project, without touching live |

| 2026-11-08 | Jobs and invoices share one `invoices` table (job card = unfinalised invoice; `doc_type` quote/invoice/credit_note), as in WS | 1:1 import of WS history; one record per job lifecycle |
| 2026-11-08 | Invariants enforced by DB triggers: finalised invoices + their lines frozen (void one-way, credit note instead), rego changes auto-logged to `vehicle_rego_history`, Xero-synced payments frozen | Can't be bypassed by app bugs or future agents |
| 2026-11-08 | DRAFT access: active staff read/write business tables, admins delete, advisors+admins record payments. Mechanics need a staff row (an account) to appear in the diary | Simple until floor feedback says otherwise |
| 2026-11-08 | Pull WS IDs from its JSON API (user's call, supersedes "API as last resort" for this gap): read-only, paced, allow-listed fields | CSV exports have no IDs; name/rego matching left ~5% ambiguous |
| 2026-11-08 | Suppliers, stock control and bundles left out of B2 | Supplier invoices unused in WS; stock may be fiction (PLAN §4) |

| 2026-11-08 | UI looks like Workshop Software for now (user's call), not Mel's brand | Staff familiarity; brand parked, not dropped |
| 2026-11-08 | ~~Signed-in pages use `export const instant = false`~~ superseded by the speed pass below | It made every click block on the server (Next docs) |
| 2026-11-08 | Diary drag uses native HTML drag and drop + `useOptimistic` | No dependency. Works with a mouse; tablets need pointer-event dragging later. |
| 2026-11-08 | Any active staff can remove lines from an open job card (migration `…145623`) | Routine correction; finalised invoices stay locked by trigger |

| 2026-11-08 | Import = generated SQL in one transaction with built-in count/money checks; customers+vehicles from the WS API pull, invoices+lines from CSV; never guess a link | Repeatable, all-or-nothing, auditable; ambiguous links go to a review file |
| 2026-11-08 | Lines store `line_subtotal` (ex GST), `line_gst`, `line_amount` (as charged) verbatim; new job cards are GST-inclusive | Matches how the shop prices; avoids deriving GST |
| 2026-11-08 | Duplicate vehicles merged on VIN (newest record wins, older regos to history); invoices keep their own historical customer | VIN is the key; ownership changes stay truthful |

| 2026-11-08 | One login per staff member, many devices at once, no idle timeout | Staff use their own devices. In WS they share a single-session login and must coordinate before signing in, or get kicked out and lose work. |

| 2026-11-08 | Staff logins created by admins in-app (`/staff`), using the Supabase secret key server-side only for Auth admin calls; staff rows still written through the admin's own session (RLS) | The user wants the main account to manage users. Smallest use of the secret key. |
| 2026-11-08 | Sign out = this device only (`scope: 'local'`) | The library default signs every device out (verified) |
| 2026-11-08 | Edit forms are conflict-safe via `updated_at`, with "Save mine anyway" | Two devices on one login must not silently overwrite each other or lose typed work |
| 2026-11-08 | Last active admin can't be demoted/deactivated/deleted (trigger) | Admins now manage staff; prevents lock-out |

| 2026-11-08 | Speed pass: no `instant = false`; `app/(app)/loading.tsx` boundary + static header (per-user bits in Suspense); `requireStaff` wrapped in React `cache`; search-as-you-type pickers (`app/(app)/search/`) instead of full dropdowns; job card lines via `useOptimistic` | Clicks change the screen in ~8 ms instead of blocking; job card 154→9 KB, new booking 104→5 KB on real-size data |
| 2026-11-08 | B4a duplicate rules: same VIN blocks (it's the same car: open it, use Change owner); same rego (current or past) warns with a "different car" tick; same mobile/phone/email warns with a "new customer" tick | VIN is the key; plates move between cars; families share phones |
| 2026-11-08 | Change owner moves the vehicle only; past invoices keep the customer they were billed to | Ownership history stays truthful (same rule as the import) |
| 2026-11-08 | Customer search uses a generated `customers.search_name` column (migration `…020738`) | One ilike covers "first last", "last" and company names |
| 2026-11-08 | Diary week view is a 7-column Mon–Sun stacked-card board (`?view=week`), server-rendered | Multiple 8am drop-offs on the same day never overlap; day headers drill into the day view |
| 2026-11-08 | Tablet diary drag uses Pointer Events (`touch`/`pen`) with `touch-none` on cards and a live ghost preview; mouse keeps native HTML drag | Touch screens don't fire HTML drag events; keeps mouse drag unchanged and avoids drag dependencies |
| 2026-11-08 | Customer, vehicle, booking and job edit actions redirect to `?saved=1` on success | Forms are keyed on `updated_at`, so returning state vanishes on remount; `?saved=1` survives remount cleanly without parent client wrappers |
| 2026-11-08 | Service-due list lives at `/vehicles?due=1` (read-only, from 180 days overdue to 30 days ahead, Melbourne date, limit 200), linked from the header nav | Gives front desk a quick call/book list without adding reminders or a separate route |
| 2026-11-08 | Workshop Software UI shell: compact top white bar (search, `+ Quick Add`, account, sign out) + dark slate left sidebar (`#2f353a`) + `/dashboard`, `/customers`, `/products`, and tabbed Transaction Centre at `/jobs` | Restores Workshop Software's layout and navigation using CSS tokens in `app/globals.css` only (no copied assets or wording) |
| 2026-11-08 | Root `/` and post-login redirect point to `/dashboard` (`next.config.ts`, `app/login/actions.ts`, brand link) instead of `/diary` | Lands staff on the Workshop Software Dashboard first (Booking Diary stays one click away in sidebar and Dashboard) |
| 2026-11-08 | One number series for job cards, quotes and invoices (max existing + 1, under a lock); an invoice keeps its job card's number, or takes the next one if that's already an invoice number | It's how WS numbered (5,069 of 5,102); max()+1 means a re-import never needs a sequence reset |
| 2026-11-08 | Finalising is done by a DB trigger (`private.finalise_invoice`) when the app sets `finalised_at`: totals = sums of the stored lines, today's Melbourne date, next number, advisors/admins only, queued for Xero. Skipped for non-`authenticated` sessions (import, seed, restore) | Any staff can edit invoices under RLS, so the rule has to live in the DB; historical totals stay verbatim |
| 2026-11-08 | Payments adjust `balance_due` by their amount (trigger), never recalculate it; only on finalised, unvoided invoices; can't overpay or over-refund | WS payment history wasn't imported, so imported balances already include WS payments |
| 2026-11-08 | Invoices are printed from `/invoices/{id}/print` and emailed as a PDF via the browser's print dialog; no email service yet | Smallest thing that works; an email provider can come later |
| 2026-11-08 | Business details for tax invoices live in `lib/business.ts` (ABN, address, phone still blank) | Not secret; one place to edit |
| 2026-11-08 | Void only for a fresh mistake: a finalised invoice made in this app, unpaid, no credit notes, not in Xero, with a reason (DB trigger `private.void_invoice`). Everything else gets a credit note | Imported WS invoices are already in Xero; voiding paid or credited invoices would break balances and Xero |
| 2026-11-08 | Credit notes store positive amounts (as WS and Xero do), must be for a finalised unvoided invoice, can't total more than it, take what they can off its balance (`credit_applied`) and the rest is a refund owed, paid out as a payment on the credit note. Credit notes can't be voided | Matches WS/Xero; keeps every balance provable from stored values |
| 2026-11-08 | Layout rules in `app/globals.css`: text wraps (`overflow-wrap`; `anywhere` in td/th/dd/li); right-aligned cells, headers and totals never wrap; tables in `overflow-x-auto` keep a 36rem minimum; form `field` styles include `min-w-0`; picker labels use `w-0 flex-1 truncate` | Long names, emails and codes were pushing pages out (user report: job card product picker). Fixing the rules once covers every page, including future ones |
| 2026-11-08 | Job cards are voided, never deleted (user: as WS does). Advisors/admins void an open job card, quote or draft credit note with a reason; it's locked (no edits, no lines, no un-void), not sent to Xero, and off the open lists | Keeps a full record; same habit staff have in WS |
| 2026-11-08 | Deposits = payments on an open job card: balance untouched until finalise, then balance = total − deposits; deposits can't exceed the total, refunds can't go below zero, a job card holding a deposit can't be voided. Quotes take no payments. Quote → job card converts in place (keeps number and lines), any staff | Matches how the counter works; every balance stays provable from stored payments |
| 2026-11-08 | Detail pages (job card, customer, vehicle) go side-by-side only from 1280 px (`xl`); below that the side panel stacks | At 1024 px the 20–22rem side panel squeezed tables and forms |
| 2026-11-09 | Xero via a **Custom Connection** (client credentials), built and tested against the Xero Demo Company first | No user login or refresh tokens to silently expire. Free on the Demo Company; a real org pays a monthly fee per connection (about $10/m AUD per Xero's docs, confirm at sign-up). Developer plan Starter is free (5 connections, 1,000 calls/day/org) |
| 2026-11-09 | Sync runs server-side with the secret key (`lib/xero.ts`), straight after a finalise or payment (`after()`), plus a Send now / Retry page at `/xero` (advisors, admins) | It's the system writing Xero IDs back; no cron or queue service to maintain |
| 2026-11-09 | Never double-post: claim each row (`xero_sync_status = 'sending'`), look the number up in Xero before creating, create as DRAFT and authorise only if Xero's total equals ours; a stored invoice Xero ID can't change (trigger). Unsure outcomes (timeout, 5xx) stay 'sending' until a person checks Xero and presses Retry | Retries are safe; a silent duplicate in the books is the worst failure |
| 2026-11-09 | Nothing is sent until `xero_settings.cutover_date` is set, nothing dated before it, nothing imported from WS. Account codes and tax types are rows in `xero_settings` (seeded with WS's 200 / 209 / 11100 / OUTPUT / EXEMPTOUTPUT) | Trial invoices on live can't leak into the real books; the accountant's answers are data changes |
| 2026-11-09 | Contacts matched to Xero by exact name (Xero names are unique), else created. Refunds on invoices (negative payments) are flagged "record in Xero by hand" | 0 live customers carry a Xero ID; Xero has no negative payments |
| 2026-11-09 | `invoices.notes` (WS History `note`, on 3,124 imported invoices) shows on the job card as "Invoice notes (printed for the customer)", editable until finalised, printed under the work description | It was imported but invisible. Assumed to be the note WS printed for the customer; confirm on a WS printout at UAT |
| 2026-11-09 | Open job cards print as an "Estimate" and open quotes as a "Quote" (same page, numbered by job card number, today's date, totals = sum of the lines, "not a tax invoice" note, no payments or PAID). Draft credit notes and voided open documents don't print | WS lets the counter print/email open ones (user report); legally they aren't tax invoices |
| 2026-11-09 | Job card lines: picking a product fills in its description and price, both editable for that line only; every open line has Edit (description, qty, unit price; GST re-worked via `lib/gst.ts`, GST-free kept; conflict-safe on the line's `updated_at`). Product defaults never change from a job card | As WS does (user report); the old blank "uses the product's if blank" fields looked uneditable |
| 2026-11-09 | WS rich-text notes (HTML) become plain text with line breaks and "• " bullets: `private.html_to_text()`, run once on live by migration `…150823` and by the importer on every re-import | 3,120 invoice notes and 679 job card notes showed raw tags (user report, job 55560). Plain text is what the textarea edits and the printout shows |
| 2026-11-09 | Type choice like WS (Invoice / Quote / Credit): Quick Add → "+ Job card" / "+ Quote" opens `/jobs/new` (vehicle and/or customer, counter sales allowed); open job cards switch to a quote and back (not while holding a deposit, app-checked); credits stay "+ Credit note" on the invoice they credit | Job cards could only be opened from a booking and quotes couldn't be made at all (user report). A credit note must name its invoice (finalise rule) |
| 2026-11-09 | Sales report at `/reports/sales?from&to` (advisors/admins, outside the shell, prints landscape): finalised invoices + credit notes (negative) by post date, grouped by customer, Ex GST / GST / Discount / Total / Cost / Profit / GP%, stored values only. Dashboard tiles: today, past 7 days, month to date (inc GST), each opens the report. Cost = line `unit_cost` x qty; new lines copy the product's `cost` | Matches WS's dashboard and report (user request). Verified on the real import: 3–9 Nov grand total identical to WS's PDF to the cent |
| 2026-11-09 | "Void and copy to a new job card" on voidable invoices (app-made, unpaid, uncredited, not in Xero): voids with the reason, then opens a new job card with the same customer, vehicle, notes and lines (stored amounts and costs). Voided invoices also get "Copy to a new job card". Not atomic: void first, then copy; if the copy fails the button on the voided invoice redoes it | Corrections right after finalising without editing an issued tax invoice (user agreed). Everything else stays credit note / second invoice |
| 2026-11-09 | Products: add/edit at `/products/new`, `/products/{id}` (code, description, brand, type, price inc GST, cost ex GST, GST-free, active; conflict-safe), "Inactive" tab to bring old ones back; no delete (deactivate). Price levels 2–4 left out | 0 products and 0 customers use price levels in WS. Changing a product never changes existing lines |
| 2026-11-09 | Diary month view (`?view=month`): whole Mon–Sun weeks, first 3 bookings per day then "+N more", day number opens the day view | User request; server-rendered like the week view |
| 2026-11-09 | Admins can permanently delete TEST documents before go-live: `public.delete_test_document()` (security definer; admin only; refuses once `xero_settings.cutover_date` exists, anything imported from WS, anything in Xero, or an invoice a credit note points at; deletes payments and lines, gives back a credit note's credit). The app asks for the admin's own password each time (throwaway sign-in, then that session only is ended). Guards stand aside via a transaction-local flag only this function sets | User's call after the concern was raised once: a shadow run needs numbers in step with WS, and numbering is max + 1, so deleting the newest test documents frees their numbers |
| 2026-11-09 | Test-delete sits behind Developer mode (My account, admins, before go-live): turned on with the admin's password, httpOnly cookie on that device for 60 minutes or until sign-out, red "Developer mode" marker in the top bar while on; deletes don't ask again. The cookie only shows the panels; `delete_test_document()` still enforces admin / not imported / not in Xero / no cutover | User asked for a settings switch so staff never see delete during the shadow run |
| 2026-11-09 | Line comments: `invoice_lines.comment` (prints under the line, italic) and `job_card_comment` ("Mechanic:", job card only) shown and editable on job cards; products get default `comment` / `job_card_comment` (migration `…090917`), copied onto the line when picked and editable per job; copied by credit notes and void-and-copy. Printed Bill to adds the customer's phone(s) and email (user's dad) | WS prints the SERVICE checklist under the line (user's sample invoice). 2,349 imported lines already had comments but nothing showed them; the importer had skipped the product-level defaults (2 products in WS: SERVICE and one fitment) |
| 2026-11-09 | Lines are grouped by type (Labour, Parts, Consumables, Accessories, Tyres, Sublet, Freight, then Other) with a total per section, on the job card and the printed invoice/quote/estimate; the printout also gets Item and GST columns (`groupLines()` in `jobs/statuses.ts`). Display only: stored lines and totals unchanged | Matches WS's printout (user's sample) |
| 2026-11-09 | Next service (date and/or km) is set from the job card's Vehicle panel, on open job cards and finalised invoices (not voided), with a "+6 months / +10,000 km" quick fill from today and the job's odometer. It stays on the vehicle (as before), so the printout shows the vehicle's current next service | WS sets it on the job card (user report); it was only editable on the vehicle page |
| 2026-11-09 | Service-due "Remind by SMS" = an `sms:` link (`sms:<mobile>?&body=…`) that opens the phone's Messages app with the user's template filled in (first name title-cased, rego, due date); nothing is sent by the app and no SMS provider is involved. Mobiles only, never for opted-out customers. On phones the due list is a card list with SMS / Call / Book | User's dad sends reminders from his iPhone; zero cost and no provider needed |
| 2026-11-10 | Branches: one app + one database for all Mel branches. `public.locations` (per-branch business details incl. own ABN, payment note, number prefix/start, sort order) and `public.staff_locations` (developer-only: no app role can write it). Every business table has `location_id` (default `private.current_location()`) plus a RESTRICTIVE "current branch only" policy; child tables follow their parent. Current branch = `x-location` header from the switcher cookie if the login has it, else its first branch; postgres sessions use `app.location`. Per-branch uniques (item codes, invoice numbers, VINs, WS ids, Xero ids); `private.same_branch()` (security definer) blocks cross-branch links; numbering per branch | The North: totally fresh, own ABN and Xero, own number series (user, 2026-11-10). Features stay shared because it's the same app |
| 2026-11-10 | New staff added by an admin get the admin's current branch (`public.grant_current_branch`, only for logins with no branch yet); every other branch-access change is done by the developers in SQL | User's rule: developers decide which logins see which branch |
| 2026-11-10 | Xero sync stays single-branch (Truganina) until per-branch credentials exist | Each branch has its own Xero org |
| 2026-11-10 | Reports: `/reports` index (sidebar, advisors/admins) → Sales, Payment reconciliation (`/reports/payments`: per day × method + detail; refunds negative, deposits on the day taken), Outstanding customer balances (`/reports/debtors`: finalised invoices with a balance, less refunds owed on credit notes, aged by invoice date as at a date), Service due. All branch-scoped by RLS, stored values only, printable | Matches WS's Payment Reconciliation / Outstanding Customer Balances (user's pick from `docs/ws-reports.md`) |
| 2026-11-10 | Invoice email: send from our own sub-address `mail.melautocare.com.au` (e.g. `Mel Auto Care <invoices@mail.melautocare.com.au>`), Reply-To the business inbox, with this app's own Resend key in `RESEND_WORKSHOP_API_KEY` (Production + Preview, Sensitive, set by the user). The integration's `RESEND_API_KEY` / `RESEND_EMAIL_DOMAIN` on the workshop project are left alone and unused. Supersedes the earlier "change the root SPF" suggestion: existing DNS records are not ours to edit | The Resend account is shared with the live booking page (see the invariant) |
| 2026-11-10 | Email: "Email to customer" panel on job cards (advisors/admins; invoices, credit notes, quotes, estimates, not voided). PDF = the print page rendered by headless Chrome as the signed-in user (`lib/pdf.ts`: puppeteer-core + @sparticuz/chromium on Vercel, local Chrome on the Mac); sent with `lib/email.ts` via the Resend REST API using `RESEND_WORKSHOP_API_KEY`, from "<branch business name> <invoices@mail.melautocare.com.au>", Reply-To the branch email, plain-text body | The emailed PDF is exactly the printout; no second invoice template to maintain; no SDK |

### 4b. Ruled out (so nobody re-suggests them)
| Idea | Why not |
|---|---|
| Full feature parity on day one | Months of work. Build features when their absence hurts. |
| Native mobile app | Responsive web covers techs on the floor |
| Recomputing historical GST | Cent drift breaks reconciliation |
| Second Claude account to stretch limits | Likely against Anthropic's terms. Use extra usage or a tier upgrade instead. |
| Obsidian vault as project handover | Project knowledge belongs in the project folder |
| OneDrive / Google Drive for automated backups | Saved sign-ins expire or get revoked, so backups silently stop. The user wants it hands-off for a handover to Melandro. |

---

## 5. Status

### Now
- **Email to customer LIVE and confirmed (2026-11-10, `workshop-bxzkqu5gb`):** the user's test send to their own address arrived with the PDF. PDF step proven locally (the send stops at "Email isn't set up" because the key is only in Vercel). First real send must go to the user's test address, NEVER milan@. Not yet confirmed: Resend shows `mail.melautocare.com.au` as Verified; Chromium cold start on Vercel.
- **Email (2026-11-10): waiting on the user.** Resend account is shared with the booking page (see the invariant). DONE: `mail.melautocare.com.au` DNS added by the user in GoDaddy and checked by the agent (DKIM TXT `resend._domainkey.mail` complete, CNAMEs `rsend.mail` and `send.mail` → Resend Forge; root MX/SPF/`book` unchanged; root `_dmarc` deliberately not added). Still to do: create a sending-only key limited to it, put it in Vercel as `RESEND_WORKSHOP_API_KEY`, optionally add `invoices@melautocare.com.au` as an alias on milan@ for Reply-To, and give a test address that is NOT milan@. Then build the Email button (PDF attached recommended).
- **Item code column fix LIVE (2026-11-10, `workshop-hah7j59z9`, upload checked clean):** `td.code > .code-wrap` (globals.css): codes keep whole words and wrap at spaces, 5.5–10rem wide; only a single word wider than that breaks. Used on the printout and job card lines.
- **Search drop-down fix LIVE (2026-11-10, `workshop-1ojasdzvd`, upload checked clean):** the picker list is `position: fixed` (placed from the input, opens upward when there's more room above, max 288 px within the screen), so panels with `overflow-hidden` no longer cut it off.
- **Customer + New menu simplified LIVE (2026-11-10, `workshop-cxi0sxk8j`, upload checked clean):** plain Booking / Job card / Quote. `/bookings/new?customer=` carries the customer (hidden `customer_id`), preselects their car if they have exactly one, and a booking with no car keeps the customer (also on edit).
- **+ New menu fixes LIVE (2026-11-10, `workshop-7ayd374ll`, upload checked clean):** closes on outside click / Escape; customer menu offers Booking per vehicle (or "add vehicle first" → vehicle form → back to a new booking).
- **"+ New" menu on customer and vehicle pages LIVE (2026-11-10, `workshop-2f4crnuzr`, upload checked clean).** Booking / Job card / Quote, prefilled (`app/(app)/new-menu.tsx`, native `<details>`). No migration.
- **Payment reconciliation + outstanding balances reports LIVE (2026-11-10, `workshop-o946y1hsj`, upload checked clean).**
- **Branches LIVE (2026-11-10).** Migration `20261110000000_branches` pushed by the user and verified (every live record and both staff on Truganina, counts identical before/after, total $2,698,085.06 incl. 3 app-made test docs, 13 restrictive policies); deployed `workshop-mx5iissn5` (upload checked clean). Advisor: expected WARN for `grant_current_branch` (checks admin itself). **Not yet exercised on live:** the switcher (no live login has two branches yet); when The North access is first granted, check switching on live (the `x-location` header must pass Supabase's gateway; it did locally). **Waiting on the user:** The North's export (prefix/start numbers, optional history import with `scripts/import-ws.py exports/north/ north`), its ABN/address/phone/email/payment note, and which logins get The North.
- **Developer SQL for branch access** (run with the DB password, e.g. Supabase SQL editor): `insert into public.staff_locations (staff_id, location_id) select s.id, l.id from public.staff s join auth.users u on u.id = s.id, public.locations l where lower(u.email) = lower('<email>') and l.code = 'north';` (remove: `delete from public.staff_locations where …`). Branch details: `update public.locations set abn = '…', address = '…', phone = '…', email = '…', payment_note = '…' where code = 'north';`
- **Remind by SMS on service-due LIVE (2026-11-09, `workshop-776tmxv2c`, upload checked clean).** Not tested on a real iPhone by the agent.
- **Next service on the job card LIVE (2026-11-09, `workshop-beg4xgtew`, upload checked clean).**
- **Lines grouped by type LIVE (2026-11-09, `workshop-f2r1tuneb`, upload checked clean).**
- **Line comments + Bill-to phone/email LIVE (2026-11-09).** Migration `20261109090917_product_comments` pushed and the 2 product defaults loaded by the user (one terminal run); verified (SERVICE has its checklist, imported total unchanged). Deployed `workshop-nll26ubgf` (upload checked clean). Fresh imports get product comments from `import-ws.py`. Open for UAT: bank details and phone numbers on the user's WS sample invoice differ from `lib/business.ts` (landline + mobile 0430 851 238 vs 0403 590 048).
- **Weak-password message fix LIVE (2026-11-09, `workshop-nimuk5paq`, upload checked clean).** Adding staff failed on live with "Couldn't create the login": Supabase leaked-password protection returned 422 "Password is known to be weak" (3 attempts in the logs). Add staff / reset password / change own password now say so.
- **Transaction Centre All + Credits tabs LIVE (2026-11-09, `workshop-ct65t3n2y`, upload checked clean).** All = every document (open first, then newest by date and number), 100 per page with Newer/Older.
- **Products add/edit + diary month view LIVE (2026-11-09, `workshop-mfe51xpsx`, upload checked clean).**
- **Delete test documents + Developer mode LIVE (2026-11-09).** Migration `20261109033432_delete_test_documents` pushed by the user and verified (security definer, anon can't execute, guard flag in both guards, imported total $2,697,965.06 unchanged, no cutover date); deployed `workshop-i7bil7j1w` (upload checked clean). Live has 3 test documents (55566, 55567 open; 55568 finalised $130). Security advisor now also flags `delete_test_document` as callable by signed-in users: intended (it checks admin + cutover itself). **Shadow run caveat:** WS has kept numbering since the 7 Nov export, so our numbers only line up with WS after a fresh re-import (cutover reset script, not yet written).
- **Sales report + dashboard sales tiles + void and copy LIVE (2026-11-09, `workshop-mn7c51w83`, upload checked clean).**
- **Line type prefill LIVE (2026-11-09, `workshop-rg0wyvgpo`, upload checked clean):** picking a product now also sets Type (still changeable; the saved line uses what's shown).
- **New job card / quote + type switch + add-line alignment LIVE (2026-11-09, `workshop-1qy149fqg`, upload checked clean).** No migration needed.
- **HTML notes fix LIVE (2026-11-09).** Migrations `…132923_xero_sync` and `…150823_html_notes_to_text` pushed by the user and verified: 0 tags or entities left in notes, 1,801 notes with bullets, total $2,697,965.06 unchanged, `invoices_guard_finalised` re-enabled, job 55560 = heading + 5 bullets. Xero settings table now exists on live (no cutover date, so inert).
- **Editable job card lines LIVE (2026-11-09, `workshop-djgmsevp5`, upload checked clean).** Estimate / quote printing LIVE (`workshop-i74nj2yh6`, upload checked clean). Emailing from the app is still print → Save as PDF → attach; a real email service is an open decision. Feature gap list vs WS written to `docs/feature-gaps.md` for the UAT with the user's dad: go through each "Not built" row (daily / sometimes / never).
- **Invoice notes LIVE (2026-11-09, `workshop-gcey2f6wu`, upload checked clean):** job card edits and shows `invoices.notes`; the printed invoice shows it under "Work:". B5 Xero is shelved until the user has the Xero developer account; its code is deployed but inert (Xero link, page and status line hidden until `XERO_CLIENT_ID`/`SECRET` are set; migration `…132923_xero_sync` pushed 2026-11-09).
- **B5 Xero sync BUILT LOCALLY, not pushed or deployed (2026-11-09).** Migration `20261108132923_xero_sync` (settings table, `xero_error`, Xero ID set-once guard), `lib/xero.ts` + `lib/xero-doc.ts` (check: `node scripts/check-xero.mjs`), `/xero` page (sidebar, advisors/admins), Xero status line on finalised invoices. 124 pgTAP checks, build clean. **Not yet tested against Xero**: waits on the user creating a Custom Connection to the Demo Company and putting `XERO_CLIENT_ID` / `XERO_CLIENT_SECRET` in `.env.development.local` (gitignored; agents never read it). Then locally: `insert into xero_settings values ('cutover_date', '<today>', 'test')`, finalise a job card, record a payment, check in the Demo Company. Unknowns to confirm there: Xero accepting a deposit dated before its invoice; per-line TaxAmount matching.
- **Quote → job card and deposits LIVE (2026-11-08):** migration `20261108110851_deposits` pushed and verified (totals unchanged), deployed (upload checked clean). "Turn into job card" on quotes; "Deposits" panel on open job cards (advisors/admins), finalise shows "Deposits of $X come off the balance". 115 pgTAP checks; layout check clean at 1280/1024/375.
- **Void open job cards LIVE (2026-11-08):** migration `20261108105243_void_open_documents` pushed and verified (totals unchanged), deployed (upload checked clean). "Void job card" panel on open job cards/quotes/draft credit notes (advisors/admins). 101 pgTAP checks.
- **Layout checks (2026-11-08):** after any UI change, load `scripts/long-text-data.sql` into the LOCAL DB (fake records with very long names, emails, codes, unbroken strings) and run `scripts/layout-check.js` in the browser at 1280, 1024 and 375 px, signed in as an admin (`window.LAYOUT_CHECK_SLICE = [0, 13]` then `[13, 25]` if the pane is slow). Both must print "clean". Add new pages to its list. All 24 pages were clean at both widths on 2026-11-08. New grid/flex rows: give shrinking children `min-w-0`; money cells `text-right` (auto no-wrap).
- **Void and credit notes LIVE (2026-11-08): migration `20261108100745_void_and_credit_notes` pushed and verified (imported totals unchanged), deployed (upload checked clean).** On a finalised invoice (advisors/admins): "+ Credit note" copies its lines into a draft credit note (remove what isn't credited, add a goodwill line), "Finalise credit note" applies it to the invoice balance and any excess becomes "Refund owed", paid out with "Record refund paid". "Void invoice" (with a reason) only shows when the invoice is voidable. Prints as an "Adjustment note" naming the original invoice. Customer "Owing" and the Invoices tab now count invoices only ("Refund due" for credit notes). 96 pgTAP checks. The 9 imported WS credit notes are unfinalised drafts with no linked invoice: part of the open-jobs decision.
- **B4b invoicing LIVE (2026-11-08): migration `20261108091804_invoicing` pushed and verified (3 triggers; imported totals unchanged, $2,697,965.06), deployed `workshop-f1gnhitox` (upload checked clean).** Finalise a job card (advisors/admins; totals from stored lines; invoice keeps the job card number; today's date), record payments and refunds (balance adjusts; overpay/over-refund refused; admins can remove a mistaken payment), printable tax invoice at `/invoices/{id}/print` (Print / Save as PDF), new job cards numbered automatically. GST line maths now in `lib/gst.ts` (check: `node scripts/check-gst.mjs`). 72 pgTAP checks. Business ABN, address and phone filled in `lib/business.ts` (ABN checksum valid); deployed 2026-11-08. On live the next new job card will be 55566. **Not built yet:** converting a quote into a job card, deposits on open job cards, emailing from the app. Void and credit notes built 2026-11-08 (migration `20261108100745_void_and_credit_notes`, local; see below).
- **Workshop Software UI shell & screens: reviewed by Claude and deployed to production (2026-11-08, `workshop-8c3wdqp0z`; upload checked clean).** Added dark slate left sidebar + compact top bar (`+ Quick Add`), `/dashboard` (KPIs, today's bookings, open job cards, service due soon), `/customers` directory, `/products` catalogue, tabbed Transaction Centre at `/jobs`, `/vehicles` search filter, status badges, breadcrumbs, and matching `/login` card; root `/` and login redirect now land on `/dashboard`. **Note for Claude review:** `app/login/actions.ts` changed `redirect("/")` to `redirect("/dashboard")`; no schema, RLS, GST, invoice math, Xero, or import changes. Next: **B4b invoicing** `[Opus / high]`, Claude only.
- **Invoice details parked for UAT with the user's dad (2026-11-08):** bank details (BSB/account) for direct deposit, payment terms / due date, warranty wording (all go in `lib/business.ts` `paymentNote` or a new field), and whether to put Mel Auto Care's logo (`public/brand/logo.png`) on the printed invoice. Don't guess them.
- **Open decision (user is testing with their dad):** `updateBooking` now stays on `/bookings/{id}?saved=1`; Claude recommends going back to `/diary?date=…` (one-line change in `app/(app)/bookings/actions.ts`). Deployed.
- **Fallback UI queue complete, reviewed by Claude and deployed to production (2026-11-08, `workshop-cy8unp8o8`; upload checked clean).** Built: (1) diary week view, (2) tablet pointer-event drag, (3) `?saved=1` confirmation on edit forms, (4) `/vehicles?due=1` service-due list + header link. Next: **B4b invoicing** `[Opus / high]`, Claude only.
- **B4a done (2026-11-08). Migration `20261108020738_customer_search_name` pushed live and verified (2,438/2,438 rows). Deployed to production 2026-11-08** (`dpl_CLwQk1hFuN3BDvu1VvLpQA3ka6jM`, Ready; upload checked: no `exports/`, `.env*` or `.claude`). Header search (rego, old rego, VIN, name, phone, email, invoice/job number) → `/search`; customer and vehicle pages (edit, conflict-safe; invoices; service history across owners; previous regos); add customer/vehicle with duplicate checks; change owner; walk-in flow from the booking picker (new customer → new vehicle → back to the booking with it chosen); job card links to both. Next: **B4b invoicing** `[Opus / high]`.
- **B1b done and live.** Migration `20261107114139_staff_and_roles` pushed to the remote
  project, public sign-ups off (verified: signup returns `signup_disabled`), first admin
  "Melandro" created, production deployed (https://workshop-coral-five.vercel.app,
  signed-out visitors redirect to `/login`). Next is **B1c (backups)** `[Opus / high]`.
- **B1 is done (B1a, B1b, B1c).** Backups run nightly and the restore test passed on a
  real backup 2026-11-08.
- **B2 done and live** (2026-11-08). 10 tables, all RLS, no seed data on live.
- **B3 prototype LIVE (2026-11-08).** Live DB still has no customer data; the admin adds
  mechanics at `/staff` so the diary gets columns. Diary day view (mechanic
  columns + Unassigned, drag to move/reassign, click empty slot to book, click to edit),
  booking create/edit/cancel, open job card from a booking, job card (status, notes,
  odometer, lines with add/remove, estimate totals, last visits), open-jobs list.
  **Before deploying:** the user pushes migration
  `20261107145623_staff_can_remove_open_job_lines` (non-admins can't remove lines on live
  until then). **Open decision:** fake demo data on the live project so staff can try it.
  Live has no mechanics yet: the diary shows only "Unassigned" until mechanic staff rows
  exist. Then get floor feedback before polishing (PLAN §3).
- **Real-data import is next, before the B3 deploy.** Export profile findings that change
  the build: exports have **no IDs** (vehicles→customers by name, invoices→vehicles by
  rego; ~5% ambiguous), **prices include GST** (B2 line columns and the B3 "ex GST" labels
  are wrong for this shop), 124 duplicate VINs to merge, and a missing `discount_total`
  column. **IDs resolved 2026-11-08** by a read-only pull from the WS JSON API
  (`exports/ws-ids-2026-11-08.json`): exact vehicle→customer links; invoices link 99.4%
  to customers and ~95% of vehicle-bearing invoices to vehicles, with a short manual
  review list after merging duplicate vehicles. Details in `docs/export-profile.md`.
- **Real-data import built and verified locally (2026-11-08).** `scripts/import-ws.py
  exports/` → `exports/import.sql` (one self-checking transaction; refuses a non-empty
  schema; counts + money must match to the cent or it rolls back) and
  `exports/import-review.csv` (now **empty**: the 72 ambiguous invoices were resolved
  exactly by a targeted read-only lookup of WS vehicle/customer history,
  `exports/ws-review-links-2026-11-08.json`, ~130 paced requests; the importer reads it).
  **Every invoice links to its customer (5,332/5,332); 4,981 to a vehicle, 351 are
  counter sales.** Local result: 2,438 customers, 2,396 vehicles (145 duplicate-VIN
  rows merged, 26 old regos to history), 751 products, 5,332 invoices (5,102 finalised),
  22,311 lines; totals $2,454,140.81 + $245,062.42 = $2,697,965.06, exact. Finalised lock
  verified on real rows. Local DB was then reset to the fake seed for UI work.
  **Run locally:** `supabase db reset --no-seed`, then
  `docker exec -i supabase_db_workshop_software psql -U postgres -d postgres -v ON_ERROR_STOP=1 < exports/import.sql`.
  **Before a live import:** push migrations `…145623`, `…153104` and `…010351`; PITR
  on; paid hosting tiers.
- **Staff management + multi-device safety LIVE (2026-11-08)** with the B3 prototype
  (migrations through `…010351` pushed, `SUPABASE_SECRET_KEY` set in Vercel, deploy upload
  verified free of `exports/` data). Admins add staff (login email + temporary password + role), change roles,
  deactivate, and reset passwords at `/staff`; everyone changes their own password at
  `/account`. DB trigger keeps at least one active admin (migration `…010351`). Sign out
  is this-device-only. Job card details and booking edits are conflict-safe (hidden
  `updated_at`; on conflict the save is held, typed input kept, "Save mine anyway"
  offered). **Before deploying:** the user adds `SUPABASE_SECRET_KEY` (Supabase secret
  key, server-only, mark Sensitive) to Vercel Production + Preview; agents never see it.
- **Supabase org on Pro (2026-11-08).** Leaked password protection ON (advisor warning gone).
  PITR add-on enabled by the user; DB shows `archive_mode=on` (WAL archived), consistent
  with PITR, but the add-on itself isn't visible to the read-only MCP: user to confirm the
  "Point in time" tab under Database → Backups. If confirmed, all three go-live backup
  invariants are met. **Vercel `milan-3859` on Pro (verified 2026-11-08)**, so commercial use
  is allowed.
- **LIVE TRIAL IMPORT DONE (2026-11-08)** from the 2026-11-07 export: verified on live,
  2,438 customers, 2,396 vehicles, 751 products, 5,332 invoices (5,102 finalised, all with
  customer, 4,981 with vehicle), 22,311 lines, total $2,697,965.06 exact. **WS is still the
  system of record**: staff keep working in WS; nothing new is entered in both. At cutover:
  clear the business tables (keep staff), re-export, re-import. A reset script for that
  still needs writing. Agents now see real data through the MCP: query counts/aggregates
  only, never select customer rows into chat.
- **Pushing migrations:** start the one-line push in the user's terminal tab with
  `run_in_terminal` so they type the password there. The chat's `!` prompt is a separate
  shell with no TTY: `PW` is empty there and each attempt is a failed login (3 today).
- **How to push migrations:** the user runs, in one terminal window (not the chat `!`
  prompt, which is a different shell):
  `PW=$(python3 -c 'import urllib.parse,getpass;print(urllib.parse.quote(getpass.getpass("DB password: "),safe=""))')`
  then `supabase db push [--dry-run] --db-url "postgresql://postgres.dyygxhytilbtwrzgnlep:${PW}@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres"`
  then `unset PW`. Session pooler, because the direct host is IPv6-only and this network
  has no IPv6. Not `supabase link`: the CLI is logged in to the user's personal Supabase
  account, which can't see this org. Verify afterwards with the MCP (`list_migrations`).
  Repeated wrong passwords get the IP temporarily banned, so stop after one failure.
- **Adding staff:** admins use `/staff` (the new login gets the admin's current branch). By
  SQL: create the auth user, insert `public.staff`, then a `public.staff_locations` row (see
  "Developer SQL for branch access"). One login per person, never shared.
- Local dev: `supabase start -x imgproxy,edge-runtime,logflare,vector,realtime,storage-api,supavisor`
  then the `dev-local-supabase` config in `.claude/launch.json` (port 3001, reads local
  keys from `supabase status`). Local test users are created by hand via the auth admin
  API; nothing with a password is committed.
- Security advisor flags `public.rls_auto_enable()` (callable by anon/authenticated).
  It's Supabase's own auto-RLS event-trigger function, which can't be called directly.
  Left alone; recheck if Supabase changes it.

### Next — build track (agents, in order, fake data only)
B1 (a, b, c), B2, B3 and B4a are done and live. What's left:
- **B4b. Invoicing** `[Opus / high]`, Claude only: done 2026-11-08 (finalise,
  numbering, GST, print, payments, void, credit notes, quote → job card, deposits).
- **B5. Xero sync against the Xero Demo Company** `[Opus / high]`, Claude only: built locally 2026-11-09, waiting on the Demo Company connection to test (see Now). Account
  codes go in a settings table (product type → account) so the accountant's answers are
  data changes, not code changes. Scope is invoices, contacts and customer payments.
- **Cutover reset script** `[Opus / high]`, Claude only: clear business tables (keep
  staff), re-import.

**Fallback queue for non-Claude agents** (UI only, `[Sonnet / medium]`, in order). Pick
from here when Claude is out of usage:
1. ~~**Diary week view**~~: done locally (2026-11-08).
2. ~~**Tablet drag in the diary**~~: done locally (2026-11-08).
3. ~~**"Saved." confirmation on edit forms**~~: done locally (2026-11-08).
4. ~~**Service-due list**~~: done locally (2026-11-08).

Rules for fallback agents: don't touch `supabase/migrations/`, RLS, `scripts/import-ws.py`,
backups, or anything invoice/GST/Xero. If a task needs a schema change, stop and leave a
note in §5 Now for Claude. Never deploy, push migrations or connect to the live database;
work on the local stack only (below). Commit locally; the user pushes.

**Local setup for any agent:** Docker running, then
`supabase start -x imgproxy,edge-runtime,logflare,vector,realtime,storage-api,supavisor`
and `supabase db reset` (fake seed). Put `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `supabase status`
into the shell's environment for `npm run dev` (don't edit `.env.local`: it holds the
live project's URL and key, and dev must never point at live). Create a local login in Studio (http://127.0.0.1:54323 → Authentication →
Add user, auto-confirm, a made-up `@example.test` email) and give it a staff row with the
SQL under "Adding staff" above (role `admin`). Checks before committing: `npx tsc --noEmit`,
`npm run lint`, `npm run build`, `supabase test db` (48 checks).

### Blocked — waits on real data or answers
| Item | Waiting on |
|---|---|
| Import scripts | Export files in `exports/` |
| Locking the schema (drop DRAFT) | Export profiled and confirmed against the draft |
| Final Xero account codes | Accountant (`docs/ws-analysis.md` §5) |
| Calling any screen "done" | Real imported data has been through it |
| Going live with Xero | All of the above, plus the cutover date |

### Next — user track
1. **Exports requested 2026-11-08** (by the agent, approved): Customers, Vehicles,
   Suppliers, Products, History and History Items (01/01/2000–08/11/2026), all **emailed**
   to `milan@melautocare.com.au` (up to an hour). User saves the attachments into
   `exports/` (gitignored), then deletes the emails. **Done: 6 CSVs in `exports/`,
   profiled 2026-11-08 → `docs/export-profile.md`** (aggregates only, via
   `scripts/profile-exports.py`). **QuickBooks Export not run**: it likely marks records
   as exported in WS, and payments already live in Xero; probably unnecessary.
2. Find the contract end date. It sets the real deadline.
3. Run through the 4 accountant questions in `docs/ws-analysis.md` §5 (5 minutes).
4. List every staff member with a role (admin / advisor / mechanic) so each gets their own
   account before go-live (they share one WS login today). Ask the floor how jobs are tracked. Statuses look unused (47 of 50 open jobs are
   still "Booked In"). The answer shapes B3.
5. Decide what to do with the 178 open jobs (finalise, void, or migrate as closed).
6. Answer the open questions in `PLAN.md` §6.

### Done (recent, keep about 10, older lives in git)
- 2026-11-08 — B4b invoicing (local): finalise trigger, document numbering, payments trigger, job card finalise and payments UI, printable tax invoice, `lib/gst.ts` with a self-check; 24 new pgTAP checks.
- 2026-11-08 — Workshop Software UI shell & screens (local): dark slate left sidebar + compact top bar with `+ Quick Add`, `/dashboard`, `/customers`, `/products`, Transaction Centre tabs (`/jobs`), `/vehicles` filter, status pills, breadcrumbs, and styled `/login`; `/` and login land on `/dashboard` (verified in browser on fake seed, 48 pgTAP, build clean).
- 2026-11-08 — Service-due list (local): `/vehicles?due=1` showing overdue and next-30-day vehicles with owner phone, opt-out badge and Book link; linked in header.
- 2026-11-08 — Edit forms "Saved." confirmation (local): `?saved=1` across customer, vehicle, booking and job details forms survives `updated_at` remounts.
- 2026-11-08 — Tablet drag in the diary (local): Pointer Events drag + ghost preview + `useOptimistic` alongside native HTML drag, verified with Playwright touch emulation.
- 2026-11-08 — Diary week view (local): Day/Week toggle, Mon–Sun board, week navigation and quick-book links.
- 2026-11-08 — B4a: search, customer and vehicle pages, duplicate checks, change owner, walk-in booking flow (verified in the browser on fake data; 48 pgTAP, build clean).
- 2026-11-07 — Wrote `PLAN.md` (extraction strategy, MVP scope, traps, stack, Xero).
- 2026-11-07 — Created this file as the cross-agent handover.
- 2026-11-07 — Initialised git. `.gitignore` excludes secrets and `exports/`, since
  real customer data must never be committed.
- 2026-11-07 — Read-only analysis of the live account, written up in
  `docs/ws-analysis.md`: self-serve exports, the data model, the vendor import schema,
  Xero linkage, and 178 open jobs flagged.
- 2026-11-07 — Read the WS → Xero mapping: all sales to 200, freight to 209, payments
  to 11100, and a purchases tax type that looks wrong (but unused). Accountant questions
  drafted in `docs/ws-analysis.md` §5.
- 2026-11-07 — Agreed the build order (B1–B5) and recorded it in §5.
- 2026-11-07 — B1a scaffold: Next.js 16 app at the repo root, builds clean.
- 2026-11-07 — B1a finished: `supabase/` initialised (not linked), `lib/supabase/`
  browser and server clients, `.env.example`, Vercel project `milan-3859/workshop`
  deployed (production: https://workshop-coral-five.vercel.app).
- 2026-11-07 — B1b (local): `staff` table + roles + RLS, pgTAP test (12 checks), proxy
  session refresh, `/login`, sign-out, home shows name/role. Verified by real sign-in
  on the local stack (admin, non-staff, wrong password, sign-out, self-signup refused,
  anon REST denied) and a clean `npm run build`.
- 2026-11-07 — B1b live: migration pushed, sign-ups off, first admin created, production
  redeployed with login.
- 2026-11-08 — Speed pass live: instant page switches, pickers, instant job card lines.
- 2026-11-08 — Staff management, own-password change, last-admin guard, this-device sign
  out, conflict-safe edits (local, 48 pgTAP checks).
- 2026-11-08 — Real-data import (local): schema revision `…153104`, importer, reconciled
  to the cent; job card switched to GST-inclusive pricing.
- 2026-11-08 — B3 prototype (local): WS-like theme, app shell, diary, bookings, job card,
  jobs list. Verified in the browser on the local stack and with a clean production build.
- 2026-11-08 — B2 live: migration pushed and verified on the remote project.
- 2026-11-08 — B2 (local): DRAFT core schema (customers, contacts, vehicles + rego
  history, products, invoices, lines, payments, bookings), fake seed, 28 new pgTAP checks
  (40 total), backup check now requires staff rows, restore test checks every table.
- 2026-11-08 — B1c done: first live backup ran green, restore test passed on it.
- 2026-11-07 — B1c (local): nightly backup workflow, dump script with sanity checks,
  restore test passing end to end on the local stack, `docs/backups.md`.
- 2026-11-07 — Fixed "sign-in does nothing" on production: functions moved to `syd1`,
  pending state on submit buttons.

### Blocked on the user
- Vendor export, contract end date, accountant answers, open questions.

---

## 6. Session log (newest last, keep about 15, prune older)

Format: `YYYY-MM-DD · agent/model · what happened · anything the next agent must know`

- 2026-11-07 · Claude Code / Opus 5.5 · Planning session. Confirmed the vendor and
  wrote PLAN.md, then this file. · User is on Claude Pro and plans to use Gemini CLI
  when Claude's 5-hour limit runs out. Building starts in a few days.
- 2026-11-07 · Claude Code / Opus 5.5 · Initialised git and added .gitignore. · Vendor
  exports go in `exports/`, which is gitignored. Never commit customer data.
- 2026-11-07 · Claude Code / Opus 5.5 · Read-only analysis of the WS account via
  Claude in Chrome (GET requests only, nothing clicked that changes data). · Enter the
  app via the root URL, since deep links fail on a cold load. Job = invoice with a
  status. The job card editor wasn't opened. Line-item structure comes from the import
  schema.
- 2026-11-07 · Claude Code / Opus 5.5 · Read the WS Xero settings, read-only. · Not
  verified: whether finalised invoices carry `xero_id` (the open-invoices endpoint has
  none, as expected). Check in the export.
- 2026-11-07 · Claude Code / Opus 5.5 · User approved starting the build before the
  export and accountant answers. Build track B1–B5 recorded in §5. · The next agent
  starts at B1. Use fake data only. Nothing goes live until the export reconciles.
- 2026-11-07 · Claude Code / Opus 5.5 · B1a pre-checks. No personal `supabase` MCP
  tools loaded (it lives in `~/.mcp.json`, disabled here). `supabase-workshop` not yet
  authorised. · Supabase CLI login is account-wide: always pass the project ref /
  `supabase link`, never run `supabase projects list` here.
- 2026-11-07 · Claude Code / Opus 5.5 · B1a scaffold, generated in scratch and copied
  in without the generator's README/AGENTS.md. Vercel CLI switched to `milan-3859`. ·
  `next dev` upserts a managed `nextjs-agent-rules` block into this file. That's
  expected: commit it, don't strip it. Session ended so the Supabase MCP tools can load.
- 2026-11-07 · Claude Code / Opus 5.5 · Finished B1a. Gate passed: `supabase-workshop`
  returns only `dyygxhytilbtwrzgnlep`, runs as `supabase_read_only_user` with
  `transaction_read_only=on`, and exposes no account-level or write tools.
  `vercel whoami` = `milan-3859`. · First deploy went to production automatically
  (Vercel does that for a project's first deploy). `vercel link` wrote a
  `VERCEL_OIDC_TOKEN` into `.env.local` (gitignored) and appended `.vercel` to
  `.gitignore`. Supabase CLI is 2.75.0 (3.0.0 available, not upgraded).
- 2026-11-07 · Claude Code / Opus 5.5 · B1b built and tested on the local stack. ·
  Gotchas: (1) in `supabase/config.toml`, `[auth.email] enable_signup = false` disables
  the whole email provider; only `[auth] enable_signup` should be false. (2) Next 16
  Cache Components: request-time reads (cookies, searchParams) go inside `<Suspense>`,
  and `lib/supabase/server.ts` calls `await connection()` because supabase-js reads the
  clock. (3) The hidden Browser pane pauses animation frames, so streamed Suspense
  content looks missing there; check the HTML instead. Remote push is the user's step.
- 2026-11-07 · Claude Code / Opus 5.5 · B1b pushed to remote and deployed. Remote state
  checked via MCP: RLS on, 4 policies, anon has no table or function access,
  authenticated has no TRUNCATE. · The read-only MCP user bypasses RLS, so its counts
  are real. Pooler host is `aws-0-ap-southeast-2`.
- 2026-11-07 · Claude Code / Opus 5.5 · User reported sign-in "not working". Supabase
  auth logs showed 7 successful logins in 10 s: the sign-ins worked, but repeat clicks on
  a slow, feedback-less button kept cancelling the redirect. Functions were in `iad1`
  against a Sydney DB. Fixed with `syd1` + pending button. · Vercel Hobby runtime logs
  return nothing useful here; use Supabase `query_logs` (auth_logs) to debug auth.
- 2026-11-07 · Claude Code / Opus 5.5 · B1c built. Repo pushed by the user to
  `carpiomilan/melauto-workshop`. Restore test first FAILED: restored `staff` was readable
  by anon and truncatable, because pg_dump doesn't replay revokes and a new Supabase DB
  grants everything by default. Fixed with `scripts/restore-prep.sql` (now an invariant).
  · Not yet run against the live DB: needs the age public key, the Actions secrets and a
  manual run. `supabase db dump` excludes the auth schema's structure but its data dump
  includes auth.users; the restore test checks this.
- 2026-11-08 · Claude Code / Opus 5.5 · Real restore test: failed twice, then passed.
  (1) live `roles.sql` has `GRANT SET ON PARAMETER log_min_messages TO
  supabase_realtime_admin`, which only Supabase can issue → filtered at restore.
  (2) live auth (v2.197.0) and storage (v1.89.13) are newer than CLI 2.75's images, so
  data referenced missing tables → the script now pins `.temp/gotrue-version` and
  `.temp/storage-version` from live. · The private backup key was used on this Mac for
  the test; the user should delete `~/Desktop/melautocare-backup-key.txt` afterwards.
- 2026-11-08 · Claude Code / Opus 5.5 · B2 schema built, seeded and tested locally (40/40
  pgTAP, lint clean, backup+restore of all 10 tables). · Import order matters: insert an
  invoice unfinalised, add its lines, then set `finalised_at`, or the guard rejects the
  lines. Tightened `backup-dump.sh` (counts COPY rows, so an empty staff table now fails
  the nightly job) and `restore-test.sh` (RLS / anon / truncate checked on every public
  table, by OID). Local test users were wiped by `db reset` and recreated by hand.
- 2026-11-08 · Claude Code / Opus 5.5 · B3 prototype. Looked at WS's dashboard and diary
  read-only in the user's Chrome (they signed in) for layout and palette; no job card
  editor opened. · Gotchas: seed must use `(now() at time zone 'Australia/Melbourne')::date`,
  not `current_date` (UTC); pgTAP users now use `pgtap-*@example.test` so local staff
  don't clash; Next 16 keeps the previous page mounted but hidden (Activity), so DOM
  queries see two pages, so check visibility. Placeholder GST in `jobs/actions.ts addLine`
  (10%/unit, cents) is B4b's to replace. Local test staff: scratchpad script, not committed.
- 2026-11-08 · Claude Code / Opus 5.5 · Ran the 6 WS self-serve exports in the user's
  Chrome (approved: emailed to milan@melautocare.com.au). · WS exports are emailed, not
  downloaded. The History date fields only accept typed dates confirmed with Tab (Escape
  clears them; the picker has no year view). QuickBooks export deliberately not run.
- 2026-11-08 · Claude Code / Opus 5.5 · Profiled the 6 WS exports with aggregates only
  (`scripts/profile-exports.py`, never prints values; numeric min/max only for
  money/quantity columns, because digits-only phones look numeric). Findings in
  `docs/export-profile.md`. · Never `head`/`cat` the export files into chat.
- 2026-11-08 · Claude Code / Opus 5.5 · Pulled WS IDs via its JSON API (user approved;
  ToS concern raised once). Customers + vehicles via `filters/*/…` feeds, open invoices via
  `job_center/*/…/*/ALL/*/…`; finalised invoices aren't in any list feed. Saved through
  the browser with allow-listed fields (WS customer records include third-party
  passwords, e.g. `vv_garage_password`; never pull whole records). Restored the user's
  Transaction Centre filter afterwards. · Only counts entered the chat.
- 2026-11-08 · Claude Code / Opus 5.5 · Built and ran the real-data import locally. The
  built-in checks caught a bug on the first run (CSV dates are ISO, not DD/MM/YYYY, so
  nothing finalised) and rolled back cleanly. · The importer prints counts only;
  `exports/import.sql` and `import-review.csv` contain customer data and stay in
  `exports/`. pgTAP still runs against the fake seed, so reset with the seed before
  `supabase test db`.
- 2026-11-08 · Claude Code / Opus 5.5 · Resolved the 72 ambiguous invoice links exactly via
  WS's own history (`vehicles/invoice_list/{id}/…` and
  `customers/invoice_list_with_find/{id}/…` + `quote_list_with_find`), ~130 paced
  read-only requests (user approved). All 72 found exactly once. · WS sessions end
  after ~30 min idle (exact time unknown) and when the same login signs in on another
  computer (per the user), so a mid-task login page is probably that, not the deep link
  (unconfirmed). Ask the user to sign in again. Never press the calendar/file buttons on
  WS lists (they create bookings/jobs). The
  browser tool times out at 45 s, but long page scripts keep running; save results via a
  download and poll ~/Downloads.
- 2026-11-08 · Claude Code / Opus 5.5 · Built staff management and multi-device safety.
  Verified locally: a second sign-in never kicks the first; the old Sign out
  (library-default `global`) killed every device; a password change (`updateUser`) signs
  the account out on ALL other devices (Supabase behaviour, so the UI says so); conflict
  hold + keep typed text + "Save mine anyway" works. · Forms that need errors/conflicts use
  `useActionState` + `lib/form-state.ts` (`failed()` returns submitted values; the form
  remounts with them via `key={state.n}`).
- 2026-11-08 · Claude Code / Opus 5.5 · Deploy incident: the Vercel CLI uploaded the
  gitignored `exports/` (real customer data) as source of a production deploy that Vercel
  then blocked (Hobby: commit author must be the account owner). Never built or served;
  the deployment was deleted with the user's approval; earlier deployments predate
  `exports/`. Fixed with `.vercelignore` (now an invariant). Commits in this repo are now
  authored as `Mel Auto Care <milan@melautocare.com.au>` (repo-local git config, user's
  choice) so Hobby deploys aren't blocked. · Before any deploy, check the upload
  excludes `exports/`.
- 2026-11-08 · Claude Code / Opus 5.5 · Speed pass (measured on a local prod build with the
  real import, timings/sizes only): first visual change ~8 ms on every click (was the full
  server time); content ~0.3 s locally, which is React's deliberate ~300 ms fallback
  throttle, not the server. · Gotchas: `usePathname()` in the static header breaks the
  build under Cache Components, so `NavLink` = Suspense(plain link) → `ActiveNavLink`;
  `window.next.router.push` is handy for timing client navigations; never print picker
  labels when testing on real data. Live signed-in speed still to be confirmed by the user
  (agents can't sign in to prod). Cold starts on Vercel Hobby remain.
- 2026-11-08 · Claude Code / Opus 5.5 · Ran the import against live (user typed the DB
  password in a terminal tab; psql from the local Supabase container, piped in because the
  terminal tool rejects `docker exec … < file`). All checks matched to the cent.
- 2026-11-08 · Claude Code / Opus 5.5 · B4a built and tested on fake data. · Gotcha: Next 16 keeps a visited page mounted (Activity), so returning to `/bookings/new` with a new `?vehicle=` kept the old picker state. Prefilled "new" forms are now keyed on their prefill (`key={vehicle?.id}` etc.); do the same for any new prefilled form. Edit forms keyed on `updated_at` lose the "Saved." note on remount (same as the job card); fine for now. `make-local-staff.mjs` must run from the project folder.
- 2026-11-08 · Claude Code / Opus 5.5 · B4a deployed. · The auto-mode classifier blocks `vercel deploy --prod` unless the user has asked for that deploy in chat. To check an upload: `vercel inspect <url>` for the `dpl_` id, then `vercel api /v6/deployments/<id>/files` (look under `src`).
- 2026-11-08 · Claude Code / Opus 5.5 · Handover to Antigravity (Claude usage ran out). Rewrote §5 build track: done items removed, Claude-only items marked, a UI-only fallback queue with rules and local setup added. · Antigravity: start at fallback item 1. B4b is Claude's.
- 2026-11-08 · Antigravity / Gemini (High) · Fallback item 1: built diary week view (`?view=week`, Mon–Sun columns, week prev/today/next, day drill-down and `+` quick-book links). · Files changed for Claude review: `lib/time.ts`, `app/(app)/diary/page.tsx`, `app/(app)/diary/diary-board.tsx`, `app/(app)/diary/diary-week.tsx`.
- 2026-11-08 · Antigravity / Gemini (High) · Fallback item 2: added Pointer Events touch/pen drag alongside HTML drag in `diary-board.tsx`; verified week view, live preview, cross-column touch drag, DB persistence and touch tap via Playwright CDP touch emulation. · Files changed for Claude review: `app/(app)/diary/diary-board.tsx`.
- 2026-11-08 · Antigravity / Gemini (High) · Fallback item 3: added `?saved=1` "Saved." banner surviving `updated_at` remounts on customer, vehicle, booking and job details forms. · Note for Claude review: `updateBooking` now redirects to `/bookings/${id}?saved=1` instead of `/diary?date=…`; `updateJob` in `app/(app)/jobs/actions.ts` only had `redirect` added to its return (no GST/invoice logic touched). Files changed: `app/(app)/customers/[id]/page.tsx`, `app/(app)/customers/customer-form.tsx`, `app/(app)/customers/actions.ts`, `app/(app)/vehicles/[id]/page.tsx`, `app/(app)/vehicles/vehicle-form.tsx`, `app/(app)/vehicles/actions.ts`, `app/(app)/bookings/[id]/page.tsx`, `app/(app)/bookings/booking-form.tsx`, `app/(app)/bookings/actions.ts`, `app/(app)/jobs/[id]/page.tsx`, `app/(app)/jobs/[id]/job-details-form.tsx`, `app/(app)/jobs/actions.ts`.
- 2026-11-08 · Antigravity / Gemini (High) · Fallback item 4: built `/vehicles?due=1` read-only service-due list (overdue + next 30 days in Melbourne time, owner phone, opt-out badge, Book link, header nav link). · Also updated `vehicles/[id]/page.tsx` overdue check from UTC to `todayISO()` and `ActiveNavLink` to strip query strings when matching pathname. Files changed for Claude review: `app/(app)/vehicles/page.tsx`, `app/(app)/vehicles/[id]/page.tsx`, `app/(app)/layout.tsx`, `app/(app)/active-nav-link.tsx`.
- 2026-11-08 · Claude Code / Sonnet 5.5 · Reviewed Antigravity's 4 commits: no migrations, scripts, env, GST or invoice logic touched; tsc, lint and build clean; week view, due list and Saved banner checked in the browser on fake data. Fixed one bug: the due list was capped at 200 of the oldest overdue vehicles, and live data has 632 overdue by over a year (stale WS dates) and 29 actually upcoming, so it now shows 180 days back to 30 ahead (130 live rows). · Open for the user: saving a booking now stays on the booking page (`?saved=1`) instead of returning to the diary; say if staff want the diary back. The tablet drag was read, not touch-tested by Claude. pgTAP not re-run (no DB changes). Not deployed.
- 2026-11-08 · Antigravity / Gemini (High) · Built Workshop Software UI shell & screens (UI only, local fake seed). Converted top bar to compact white header (`+ Quick Add`, search, account, sign out) + dark slate left sidebar (`#2f353a`) with icons (`ActiveNavLink` distinguishes `/vehicles` vs `/vehicles?due=1`), added `/dashboard` (exact KPI counts, today's bookings, open jobs, service due), `/customers` directory (filter + type tabs), `/products` read-only catalogue, Transaction Centre tabs on `/jobs` (`Open Jobs`, `Quotes`, `Bookings`, `Invoices`), `/vehicles` text filter, `STATUS_BADGE` colour pills, detail breadcrumbs, and styled `/login` card; updated `/` and post-login redirect to `/dashboard`. Verified in Chromium (desktop + 390px mobile) with zero errors, `tsc`, `lint`, `build`, and `supabase test db` (48 checks). · Files changed/created for Claude review: `app/globals.css`, `next.config.ts`, `app/login/page.tsx`, `app/login/actions.ts`, `app/(app)/layout.tsx`, `app/(app)/nav-link.tsx`, `app/(app)/active-nav-link.tsx`, `app/(app)/quick-add-menu.tsx`, `app/(app)/dashboard/page.tsx`, `app/(app)/jobs/statuses.ts`, `app/(app)/jobs/page.tsx`, `app/(app)/jobs/[id]/page.tsx`, `app/(app)/customers/page.tsx`, `app/(app)/customers/[id]/page.tsx`, `app/(app)/vehicles/page.tsx`, `app/(app)/vehicles/[id]/page.tsx`, `app/(app)/bookings/[id]/page.tsx`, `app/(app)/products/page.tsx`.
- 2026-11-08 · Claude Code / Sonnet 5.5 · Reviewed Antigravity's UI shell commit (`fe7765c`, 19 files). Clean: no migrations, scripts, env, RLS, GST/invoice or auth logic touched (login change is only the redirect to `/dashboard`); job card is the same components rearranged; search text on the new list pages is allowlisted (no PostgREST filter injection); all lists capped; tsc, lint and build clean; login, dashboard, customers, products, jobs tabs and vehicles render with no on-screen errors on fake data. Dashboard KPIs match live counts (178 open jobs, 43 quotes, 4 unpaid). Fixed the dashboard tile label (it counts 180 days overdue to 30 ahead, not just 30 days). · The Next.js dev warning "uncached data outside Suspense" fires on old pages too (`/diary`, `/search`, `/staff`), so it is not from this change; production build passes. Not touch-tested; not checked at phone width or on live data. Not deployed.
- 2026-11-08 · Claude Code / Opus 5.5 · B4b invoicing built and tested locally (pgTAP 72/72; browser on fake data: add lines → finalise $256.90 → pay $100 → overpay and over-refund refused → pay off → print). · Live facts used (aggregates only): WS numbers 50002–55565, one series shared by job cards and invoices; 0 payments imported; 5 finalised invoices with a balance. The seed's paid invoices now start owing their total and the payments bring them to 0 (the payment trigger runs on the seed too). Restores use `session_replication_role = replica`, so the payment trigger won't double-count. Server-action files can only export async functions (`PAYMENT_METHODS` lives in `jobs/statuses.ts`). `lib/business.ts` ABN/address/phone are unknown: ask the user, never guess.
- 2026-11-08 · Claude Code / Opus 5.5 · User couldn't find Print: it was a small white button only on finalised invoices. Now a teal "Print invoice" button on the invoice header plus a Print link per row in the Invoices tab; deployed. · The production deploy is blocked by the auto-mode classifier unless the user says "deploy" in that same message thread; ask, don't retry.
- 2026-11-08 · Claude Code / Opus 5.5 · Invoice review against ATO tax invoice rules: added business email, GST-free lines marked `*` with footnote (ATO: mixed taxable/GST-free sales must say which), "Unit price (inc GST)" label, PAID stamp when balance is $0, next service due from the vehicle. Checked in the browser on fake data. Bank details, terms, warranty and logo parked for UAT. · Next service on a reprinted old invoice shows the vehicle's current due date, not the one at the time.
- 2026-11-08 · Claude Code / Opus 5.5 · Printed invoices showed the browser's own header/footer (URL, date, title). Fixed with `@page { margin: 0 }` on the print page plus 15mm inner padding; the Print button sets the tab title to "Tax invoice <no> - Mel Auto Care" so the PDF is named after the invoice. · Not checked in a real print dialog by the agent (no tool for it); Safari has its own header/footer setting.
- 2026-11-08 · Claude Code / Opus 5.5 · Deployed the invoice improvements (email, GST-free marks, inc-GST label, PAID stamp, next service, no browser header/footer, PDF name). Upload checked clean.
- 2026-11-08 · Claude Code / Opus 5.5 · Void and credit notes built and tested (pgTAP 96/96; browser on fake data: void a fresh invoice, full credit on an unpaid invoice, partial credit on a paid one → refund owed → paid out, adjustment note printed). · Live facts (aggregates): 9 imported credit notes, all positive, unfinalised, unlinked (the importer's migration dropped the credit-note link check); 0 invoices have a Xero ID, so B5 must match existing Xero invoices by number/date, not ID. invoices now has two FKs to staff (assigned_staff_id, voided_by): name the FK if ever embedding staff from invoices. The old core test that voided a paid seed invoice now runs as postgres.
- 2026-11-08 · Claude Code / Opus 5.5 · User reported a long product name pushing the job card out. Root causes: grid/flex items don't shrink below content (`min-width: auto`), unbroken strings don't wrap, and the picker's chosen label set the form's minimum width (booking form 1,277 px wide on a phone). Fixed with global CSS rules plus a few targeted cells; added a long-text stress dataset and an automatic layout check (overflow + mid-word breaks), now clean on all 24 pages at 1280 and 375 px. The printed invoice also lost its Qty/Unit/Amount columns off the page with a long description; fixed. · Next keeps visited pages mounted, so after a code change re-check with a full reload or you'll see stale classes. The hidden Browser pane is slow; run long checks in halves.
- 2026-11-08 · Claude Code / Opus 5.5 · Void for open job cards, quotes and draft credit notes (user wants WS's void-not-delete). DB: void trigger allows unfinalised docs with a reason; the invoice guard now locks voided open docs; the lines guard blocks voided docs too. · Admins can still delete an open job card through the API (RLS), but the app offers no delete. Layout check not re-run for the new panel (DB reset wiped the long-text data).
- 2026-11-08 · Claude Code / Opus 5.5 · Quote → job card and deposits. DB: payments on open job cards are deposits (no balance change until finalise; finalise subtracts them; void blocked while held). Layout check now also at 1024 px: found tables squeezed by the side panel, so detail pages go two-column only at xl, the 36rem table minimum applies only under 768 px, the week view needs 48rem, payment date/reference take full rows. · Browser test: quote → job card → $200 deposit → finalise $616 → $416 owing; void refused while the deposit was held.
- 2026-11-09 · Claude Code / Opus 5.5 · B5 Xero sync built locally (not pushed, not deployed). Checked Xero's current terms first: developer Starter plan free (5 connections, 1,000 calls/day/org); Custom Connections free on the Demo Company, paid per org otherwise; granular scopes since 2 March 2026 (`accounting.invoices`, `accounting.payments`, `accounting.contacts`). · Idempotency-Key headers only last 6 minutes in Xero, so double-post protection is the row claim + number lookup instead. Credit notes store their Xero CreditNoteID in `xero_invoice_id`. `ddmmyyyy` now lives in `lib/format.ts` (older pages still have local copies).
- 2026-11-09 · Claude Code / Opus 5.5 · Invoice notes: the imported WS invoice note (`invoices.notes`) was stored but shown nowhere; now on the job card (editable while open) and the printed invoice. Checked on fake data (save, job card, print). · Layout check not re-run: the new textarea/dd/p fall under the global wrap rules.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed invoice notes plus the inert Xero code (`workshop-gcey2f6wu`, upload checked clean). · `/xero` and the Xero UI check `xeroConfigured()` first, because live has no `xero_settings` table until the migration is pushed. Print is finalised-only today; open job cards and quotes can't be printed (user asked, 2026-11-09).
- 2026-11-09 · Claude Code / Opus 5.5 · Print for open job cards (Estimate) and quotes (Quote); checked on fake data (estimate, quote, tax invoice still has PAID/balance). User was surprised by missing WS features, so wrote `docs/feature-gaps.md` (built / partly / not built, from `docs/ws-analysis.md` §3). · The WS feature set was never cloned screen by screen; scope is decided per feature at UAT.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed estimate/quote printing (first upload attempt failed with "fetch failed", retry fine). Job card lines: product picks prefill editable description/price; Edit per line. Tested on fake data: override saved (product default unchanged), edit 2 × $20.00 = $40.00 with GST $3.64, no page scroll at 375 px. · `Option` from `searchProducts` now carries `description`/`price`; `SearchPicker` has `onPick`.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed editable job card lines (`workshop-djgmsevp5`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Notes from WS were HTML. Added `private.html_to_text()` (pgTAP 5 checks, 129 total), a migration converting live notes, and the importer now runs it. Ran the real import locally: checks pass, 0 HTML left, 1,801 notes with bullets; local reset to the fake seed after. · The migration disables `invoices_guard_finalised` for its one UPDATE because voided open job cards are otherwise locked. WS notes max out at 5,000 chars (probably truncated by WS).
- 2026-11-09 · Claude Code / Opus 5.5 · User pushed `…132923_xero_sync` + `…150823_html_notes_to_text` (terminal tab, one attempt). Verified via MCP with counts only.
- 2026-11-09 · Claude Code / Opus 5.5 · Add-line form fields now align (items-start; Product's helper text had pushed its label up). New `/jobs/new` with Invoice/Quote choice, Quick Add links, "Turn into quote". Checked on fake data: quote created from a vehicle (customer = owner, odometer copied), quote → job card → quote. · Seed job card numbers aren't numeric, so new local documents number from 1; live continues from 55566. "No deposit" on Turn into quote is checked in the app, not the DB.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed new job card / quote, type switch and add-line alignment (`workshop-1qy149fqg`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Product pick now fills Type too (it stayed on "labour" though the saved line used the product's type). The server now saves the Type as shown, falling back to the product's. Checked on fake data: OF-TEST1 → part, saved as part.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed line type prefill (`workshop-rg0wyvgpo`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Sales report and dashboard tiles. Checked against WS on the real import (local): 3–9 Nov 14 invoices, $6,036.41 / $603.59 / $6,640.00, cost $118.18, profit $5,918.23, GP 98.04 (same as WS's PDF); tiles $0.00 / $6,640.00 / $9,220.00 (same as WS). Live has one extra $130 invoice finalised in-app during testing. · Run `supabase test db` before `make-local-staff.mjs` (extra local admins break the admin-guard test). Local reset to the fake seed after.
- 2026-11-09 · Claude Code / Opus 5.5 · Void and copy: tested on fake data (custom line $165 → finalise → void and copy → original voided with reason, new open job card with the same line, browser lands on it). `SubmitButton` now takes `name`/`value`. · In the hidden pane, scripts right after a client navigation can grab the previous page's form (Activity); navigate fresh before driving forms.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed sales report, dashboard sales tiles and void and copy (`workshop-mn7c51w83`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Products add/edit and diary month view, checked on fake data (product added, duplicate code refused by the unique key, price edited and deactivated; November month grid with today and bookings). · The hidden Browser pane never hydrates streamed pages, so forms submit as plain POSTs there: success paths (redirects) work, error paths show a blank page or a Next dev invariant error ("cookies object does not match"). Not a user bug; test error states with the pane visible. Layout check not re-run (needs a visible pane).
- 2026-11-09 · Claude Code / Opus 5.5 · Delete test documents: DB function + guard bypass flag, 10 pgTAP checks (139 total), Delete (test data) panel for admins. Local test: seeded paid finalised invoice deleted with its payment and 3 lines; the password-check session was ended (admin left with 1 session). · Wrong-password message not seen (hidden pane can't show error states).
- 2026-11-09 · Claude Code / Opus 5.5 · Developer mode switch (lib/dev-mode.ts, My account panel, header marker, cleared on sign-out). Tested locally: panel hidden when off, on until +60 min after the password, panel and marker shown, Turn off hides them again.
- 2026-11-09 · Claude Code / Opus 5.5 · User pushed `…033432_delete_test_documents` (one attempt); developer mode deployed (`workshop-i7bil7j1w`). Verified via MCP. · Expected advisor WARN: `authenticated_security_definer_function_executable` for `delete_test_document`.
- 2026-11-09 · Claude Code / Opus 5.5 · Added All and Credits tabs to the Transaction Centre (WS has Quote / Open Invoices / Credits / All). Checked on fake data.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed All + Credits tabs (`workshop-ct65t3n2y`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Diagnosed "creating users not working": edge logs showed POST /auth/v1/admin/users 422, auth logs "Password is known to be weak and easy to guess" (leaked-password protection, on since 2026-11-08). Fixed the three password messages. · Supabase logs MCP now uses ClickHouse: `select ... from logs where source = 'auth_logs'` with `log_attributes['error']` (old `auth_logs` table name no longer works).
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed the weak-password message fix (`workshop-nimuk5paq`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Line comments: checked locally (product with a 3-line comment picked → comment and mechanic note prefilled → saved → shown on the job card → italic on the printed estimate, mechanic note not printed). · `supabase migration new` reads stdin when not a TTY: run it with `< /dev/null` or it hangs.
- 2026-11-09 · Claude Code / Opus 5.5 · Pushed product comments + loaded defaults (user, one password), deployed line comments (`workshop-nll26ubgf`).
- 2026-11-09 · Claude Code / Opus 5.5 · Grouped lines by type with section totals on job card and printouts. Checked on fake data (Labour $154 + Parts $44 sections, printout with Item/GST columns, no sideways scroll at 375 px).
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed grouped lines (`workshop-f2r1tuneb`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Next service form on the job card. Checked on fake data: quick fill gave 9/5/2027 and 210,400 + 10,000 km, saved to the vehicle, "Next service saved." shown.
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed next service on the job card (`workshop-beg4xgtew`, upload checked clean).
- 2026-11-09 · Claude Code / Opus 5.5 · Remind by SMS links + phone card list on /vehicles?due=1. Checked at 375 px on fake data (template filled, no-mobile and opted-out handled).
- 2026-11-09 · Claude Code / Opus 5.5 · Deployed Remind by SMS (`workshop-776tmxv2c`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · Branches (locations) built and proven locally. Tests caught two real holes before they shipped: inside a security-definer function `current_user` is the owner, so branch detection now keys on `auth.uid()`; and the cross-branch link check had to be security definer or RLS hid the other branch's row. · `supabase migration new … < /dev/null`. pgTAP files set `app.location` and give test staff Truganina; seed sets `app.location`. `lib/business.ts` removed: print/report read `public.locations`. Local test staff script grants Truganina (+ The North for the admin).
- 2026-11-10 · Claude Code / Opus 5.5 · Pushed branches (user, one attempt) and deployed (`workshop-mx5iissn5`). Verified counts before/after via MCP.
- 2026-11-10 · Claude Code / Opus 5.5 · Read WS Analytics in the user's Chrome (read-only, names and filter options only): 41 reports in 7 groups + Statements + Export, mapped against ours in `docs/ws-reports.md`. · WS has already issued 55566 and 55568 today (its dashboard activity), so WS numbering has moved past the 7 Nov export: the shadow run needs the fresh re-import before numbers line up.
- 2026-11-10 · Claude Code / Opus 5.5 · Payment reconciliation and outstanding balances reports + Reports page. Checked: fake payments split EFTPOS $332.20 / card $198.00; debtors on the real import = live (4 customers, $2,095.00, all 90+ days). Local reset to the fake seed after. · The Browser pane keeps the branch cookie across DB resets; a "branch is empty" surprise usually means it's still on The North.
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed the two reports + Reports page (`workshop-o946y1hsj`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · "+ New" drop-down (Booking / Job card / Quote) replaces "+ New booking" on vehicle pages and "Book" on customer vehicle rows; customer header gets Job card / Quote. Checked on fake data (links prefilled, /jobs/new shows the customer).
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed the + New menu (`workshop-2f4crnuzr`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · + New menu: client component now (outside click / Escape closes it); customer header gets Booking entries from their vehicles. Checked on fake data.
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed + New menu fixes (`workshop-7ayd374ll`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · User disliked per-vehicle booking entries: customer menu is Booking / Job card / Quote again; bookings can belong to a customer without a car. Checked on fake data (prefill with their one car; saved car-less booking kept the customer).
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed the simpler customer menu (`workshop-cxi0sxk8j`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · Product list cut off at the panel edge (user screenshot): SearchPicker list now fixed-positioned and sized to the viewport. Checked at 1280x800: list bottom 787/800, last item reachable.
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed the search drop-down fix (`workshop-1ojasdzvd`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · "SERVIC/E" split on the printout: the global `td { overflow-wrap: anywhere }` let the table shrink the Item column to almost nothing. Live codes: max 40 chars, longest word 17. Checked with SERVICE / a 4-word code / a 17-char word / a 40-char unbroken code: 1 / 2 / 1 / 3 lines, no sideways scroll at 375 px.
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed the item code column fix (`workshop-hah7j59z9`, upload checked clean).
- 2026-11-10 · Claude Code / Opus 5.5 · Learned the Resend account is shared with the live booking page (another project). Recorded its rules as an invariant and revised the email plan: own sub-address and own key; the earlier advice to edit the root SPF record is withdrawn.
- 2026-11-10 · Claude Code / Opus 5.5 · Built email-to-customer (PDF via headless Chrome of the print page). Added puppeteer-core 25.16.0 + @sparticuz/chromium 153.0.0 (serverExternalPackages); npm audit unchanged (8 moderate, dev-only). · A heredoc-heavy Bash command was blocked by a safety check; write files with Write/Edit instead.
- 2026-11-10 · Claude Code / Opus 5.5 · Deployed email to customer (`workshop-2myopbktn`, upload checked clean). Waiting on the user's test send to their own address.
- 2026-11-10 · Claude Code / Opus 5.5 · First live send failed: "input directory /var/task/node_modules/@sparticuz/chromium/bin does not exist" (the binaries aren't imported, so tracing skipped them). Fixed with `outputFileTracingIncludes` keyed `"/jobs/*"`: keys are globs, so "/jobs/[id]" never matched (brackets = character class) and the route group isn't part of the key. Verified in `.next/server/app/(app)/jobs/[id]/page.js.nft.json`.
- 2026-11-10 · Claude Code / Opus 5.5 · User confirmed the live test email arrived with the PDF. Email to customer is done.
\n- 2026-11-10 · Claude Code / Opus 5.5 · Handover prep: user is switching this session to Sonnet 5.5 high (weekly Opus limit) and letting Antigravity (Gemini 4 Argon / Opus 5.5) do backend work. Replaced the Claude-only rule with a review protocol in §3 (branches, no live actions, pgTAP required, reviewer re-runs checks and walks the invariants).\n