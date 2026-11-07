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
- **No go-live without** point-in-time recovery enabled, an external `pg_dump`
  schedule and one tested restore.
- **Supabase defaults are fail-closed:** auto-expose new tables is OFF and auto-RLS is
  ON. Every migration that creates a table must explicitly `GRANT` the access it needs
  and add RLS policies, or the table stays unreachable. That's intended. Never fix it
  by disabling RLS.

### Who owns what across agents

High-stakes modules stay with **Claude Code**: import/migration scripts, invoice and
GST logic, Xero sync, RLS/auth policies, and backups. Fallback agents take UI, styling,
forms, tests and docs. If a fallback agent must touch a high-stakes module, it notes
that in §6 so the next Claude session reviews the diff.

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

### 4b. Ruled out (so nobody re-suggests them)

| Idea | Why not |
|---|---|
| Full feature parity on day one | Months of work. Build features when their absence hurts. |
| Native mobile app | Responsive web covers techs on the floor |
| Recomputing historical GST | Cent drift breaks reconciliation |
| Second Claude account to stretch limits | Likely against Anthropic's terms. Use extra usage or a tier upgrade instead. |
| Obsidian vault as project handover | Project knowledge belongs in the project folder |

---

## 5. Status

### Now
- **B1a part-done.** Done: Next.js 16.4.5 (App Router, TS, Tailwind 4, ESLint, npm)
  at the repo root, placeholder home page, `@supabase/supabase-js` + `@supabase/ssr`
  installed. `npm run build` and `npm run lint` pass. **Left for B1a, in order:**
  1. Confirm the `supabase-workshop` MCP sees only `dyygxhytilbtwrzgnlep`, read-only
     (user authorised it mid-session, so a fresh session is needed for the tools to load).
  2. `supabase init` (local `supabase/` folder for migrations). No `supabase link` yet.
  3. `lib/supabase/client.ts` and `server.ts` using `@supabase/ssr`. Read
     `node_modules/next/dist/docs/` first (Next 16 APIs differ). No session-refresh
     proxy yet, that's B1b.
  4. `.env.example` with `NEXT_PUBLIC_SUPABASE_URL=https://dyygxhytilbtwrzgnlep.supabase.co`
     and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=`. The user pastes the key into
     `.env.local` and the Vercel project env.
  5. Deploy: `vercel whoami` must print `milan-3859` (the business account, never
     `cupenhagen`). Then `vercel link` + deploy.
- `npm install` reported 8 moderate audit findings from the scaffold. Not fixed (no
  `--force`). Review at B1b.

### Next — build track (agents, in order, fake data only)
- **B1a. Scaffold** `[Sonnet / medium]`: Next.js app, Supabase project wiring, folder
  structure, running locally. Business Vercel account exists and the CLI is logged in
  as `milan-3859`. Never deploy to the personal account. Progress is in §5 Now.
- **B1b. Auth, roles and RLS** `[Opus / high]`: login, staff roles, and RLS policies on
  every table.
- **B1c. Backups** `[Opus / high]`: scheduled `pg_dump` to separate storage plus one
  tested restore. PITR (paid) is turned on before real data goes in, not needed for
  the fake-data phase.
- **B2. Draft schema** `[Opus / high]`, from the vendor import schema
  (`docs/ws-analysis.md` appendix) as migrations, marked DRAFT. Skip marine, trailer,
  multi-engine and sales fields. Seed with fake data. Expect changes once the export lands.
- **B3. Booking diary and job card prototype** `[Sonnet / medium]` on seed data. Show
  it to staff early. The diary is the biggest adoption risk, so get feedback before
  polishing.
- **B4a. Search** (rego, phone) `[Sonnet / medium]`.
- **B4b. New-invoice GST maths** `[Opus / high]`. Doesn't depend on the accountant.
- **B5. Xero sync against the Xero Demo Company** `[Opus / high]`. Account codes go in
  a settings table (product type → account) so the accountant's answers are data
  changes, not code changes. Scope is invoices, contacts and customer payments.

### Blocked — waits on real data or answers
| Item | Waiting on |
|---|---|
| Import scripts | Export files in `exports/` |
| Locking the schema (drop DRAFT) | Export profiled and confirmed against the draft |
| Final Xero account codes | Accountant (`docs/ws-analysis.md` §5) |
| Calling any screen "done" | Real imported data has been through it |
| Going live with Xero | All of the above, plus the cutover date |

### Next — user track
1. Run the self-serve exports into `exports/`. That's Actions → Export (all 5) and
   Actions → QuickBooks Export (all types, full date range). This unblocks the most.
   See `docs/ws-analysis.md` §2.
2. Find the contract end date. It sets the real deadline.
3. Run through the 4 accountant questions in `docs/ws-analysis.md` §5 (5 minutes).
4. Ask the floor how jobs are tracked. Statuses look unused (47 of 50 open jobs are
   still "Booked In"). The answer shapes B3.
5. Decide what to do with the 178 open jobs (finalise, void, or migrate as closed).
6. Answer the open questions in `PLAN.md` §6.

### Done (recent, keep about 10, older lives in git)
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
