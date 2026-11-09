import { createAdminClient } from "@/lib/supabase/admin";
import { cents, setting, xeroDocument, type XeroSettings } from "@/lib/xero-doc";

/**
 * SERVER ONLY. Sends finalised invoices, credit notes, their customers (as contacts) and
 * customer payments to Xero through a Custom Connection (client credentials: no user
 * login, no refresh tokens to expire). Runs with the secret key because it's the system
 * writing Xero IDs back, not a staff member.
 *
 * Never double-posts:
 *  - each row is claimed first (xero_sync_status = 'sending'), so two runs can't send it;
 *  - an invoice/credit note is looked up in Xero by number before it's created, and the
 *    database won't let a stored Xero ID change;
 *  - nothing dated before the cutover_date setting is sent, nor anything imported from WS;
 *  - if we can't tell whether Xero got it (network error, timeout, 5xx), the row stays
 *    'sending' and the Xero page asks a person to check Xero before retrying.
 * Payments (refunds) that Xero can't take as a payment are marked 'manual'.
 */

const TOKEN_URL = "https://identity.xero.com/connect/token";
const API = "https://api.xero.com/api.xro/2.0";

/** definite = Xero refused it, so nothing was created and it's safe to retry. */
class XeroError extends Error {
  constructor(message: string, readonly definite: boolean) {
    super(message);
  }
}

export const xeroConfigured = () => Boolean(process.env.XERO_CLIENT_ID && process.env.XERO_CLIENT_SECRET);

let token: { value: string; expires: number } | null = null;

async function accessToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${process.env.XERO_CLIENT_ID}:${process.env.XERO_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res?.ok) throw new XeroError(`Couldn't sign in to Xero${res ? ` (${res.status})` : ""}. Check the Xero app's client ID and secret.`, true);
  const j = await res.json();
  token = { value: j.access_token, expires: Date.now() + j.expires_in * 1000 };
  return token.value;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function xero(method: "GET" | "PUT" | "POST", path: string, body?: unknown): Promise<Json> {
  const auth = await accessToken();
  let res: Response;
  try {
    res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${auth}`, Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new XeroError("Couldn't reach Xero.", method === "GET");
  }
  const j = await res.json().catch(() => null);
  if (res.ok) return j;
  const validation = j?.Elements?.flatMap((e: Json) => e.ValidationErrors ?? []).map((v: Json) => v.Message);
  const msg = validation?.length ? validation.join(" ") : j?.Detail ?? j?.Message ?? `Xero error ${res.status}`;
  if (res.status === 401) token = null;
  // 4xx: Xero refused it (validation, auth, rate limit), so nothing was created.
  throw new XeroError(String(msg).slice(0, 500), method === "GET" || res.status < 500);
}

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

async function findDocument(credit: boolean, number: string): Promise<Json | null> {
  const found = credit
    ? (await xero("GET", `/CreditNotes?where=${encodeURIComponent(`CreditNoteNumber=="${q(number)}"`)}`)).CreditNotes
    : (await xero("GET", `/Invoices?InvoiceNumbers=${encodeURIComponent(number)}`)).Invoices;
  const mine = (found ?? []).filter((d: Json) => d.Type === (credit ? "ACCRECCREDIT" : "ACCREC"));
  return mine[0] ?? null;
}

type Db = ReturnType<typeof createAdminClient>;

// ponytail: one Xero connection (env XERO_CLIENT_ID/SECRET) for one branch. Each branch has
// its own Xero org; when a second branch connects, give credentials per branch code and loop.
const XERO_BRANCH = "truganina";

async function loadSettings(db: Db, loc: string): Promise<XeroSettings> {
  const { data, error } = await db.from("xero_settings").select("key, value").eq("location_id", loc);
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.key, r.value]));
}

type Customer = { id: string; company_name: string | null; first_name: string | null; last_name: string | null; email: string | null; xero_contact_id: string | null };

/** Links the customer to a Xero contact: the existing one with the same name, or a new one. */
async function ensureContact(db: Db, c: Customer): Promise<string> {
  if (c.xero_contact_id) return c.xero_contact_id;
  const name = (c.company_name?.trim() || [c.first_name, c.last_name].filter(Boolean).join(" ").trim()).slice(0, 255);
  // Xero contact names are unique, so the same name is the same contact (as WS synced them).
  const find = async () =>
    (await xero("GET", `/Contacts?includeArchived=true&where=${encodeURIComponent(`Name=="${q(name)}"`)}`)).Contacts?.[0]?.ContactID as string | undefined;
  let id = await find();
  if (!id) {
    try {
      const contact = {
        Name: name,
        ...(c.company_name ? {} : { FirstName: c.first_name ?? undefined, LastName: c.last_name ?? undefined }),
        ...(c.email ? { EmailAddress: c.email } : {}),
      };
      id = (await xero("PUT", "/Contacts", { Contacts: [contact] })).Contacts[0].ContactID as string;
    } catch (e) {
      id = await find(); // another run created it meanwhile
      if (!id) throw e;
    }
  }
  await db.from("customers").update({ xero_contact_id: id }).eq("id", c.id).is("xero_contact_id", null);
  return id;
}

/** Xero ID of a finalised invoice: stored, or (for WS-era invoices WS already sent) looked up by number. */
async function invoiceXeroId(db: Db, inv: { id: string; doc_type: string; invoice_number: string | null; xero_invoice_id: string | null; imported_id: string | null }) {
  if (inv.xero_invoice_id || !inv.imported_id || !inv.invoice_number) return inv.xero_invoice_id;
  const found = await findDocument(inv.doc_type === "credit_note", inv.invoice_number);
  if (!found) return null;
  const id = (inv.doc_type === "credit_note" ? found.CreditNoteID : found.InvoiceID) as string;
  await db.from("invoices").update({ xero_invoice_id: id }).eq("id", inv.id).is("xero_invoice_id", null);
  return id;
}

async function sendDocument(db: Db, s: XeroSettings, id: string) {
  const { data: claimed } = await db
    .from("invoices")
    .update({ xero_sync_status: "sending", xero_error: null })
    .eq("id", id)
    .is("xero_invoice_id", null)
    .or("xero_sync_status.is.null,xero_sync_status.eq.failed")
    .select("id");
  if (!claimed?.length) return; // another run has it

  try {
    const { data: doc, error } = await db
      .from("invoices")
      .select("doc_type, invoice_number, post_date, price_includes_tax, total, credit_applied, credit_note_for_id, customers(id, company_name, first_name, last_name, email, xero_contact_id), vehicles(rego), invoice_lines(line_no, line_type, item_code, description, quantity, unit_price, line_gst)")
      .eq("id", id)
      .single();
    if (error) throw error;
    if (!doc.customers) throw new XeroError("No customer on this invoice.", true);
    const credit = doc.doc_type === "credit_note";

    // A credit note goes against its invoice in Xero, so that must be there first.
    let parentXeroId: string | null = null;
    let reference = doc.vehicles?.rego ?? null;
    if (credit) {
      const { data: parent, error: pe } = await db
        .from("invoices")
        .select("id, doc_type, invoice_number, xero_invoice_id, imported_id")
        .eq("id", doc.credit_note_for_id!)
        .single();
      if (pe) throw pe;
      parentXeroId = await invoiceXeroId(db, parent);
      if (!parentXeroId) throw new XeroError(`Invoice ${parent.invoice_number} isn't in Xero yet.`, true);
      reference = `Invoice ${parent.invoice_number}`;
    }

    const contactId = await ensureContact(db, doc.customers);
    let x = await findDocument(credit, doc.invoice_number!);
    if (x && !["DRAFT", "SUBMITTED", "AUTHORISED", "PAID"].includes(x.Status)) {
      throw new XeroError(`Number ${doc.invoice_number} is already used in Xero (${x.Status.toLowerCase()}).`, true);
    }
    if (!x) {
      const lines = [...doc.invoice_lines].sort((a, b) => a.line_no - b.line_no);
      const body = xeroDocument({ ...doc, reference }, lines, s, contactId);
      x = credit
        ? (await xero("PUT", "/CreditNotes", { CreditNotes: [body] })).CreditNotes[0]
        : (await xero("PUT", "/Invoices", { Invoices: [body] })).Invoices[0];
    }
    const xeroId: string = credit ? x.CreditNoteID : x.InvoiceID;
    if (cents(x.Total) !== cents(doc.total)) {
      throw new XeroError(`Xero's total ($${Number(x.Total).toFixed(2)}) doesn't match ours ($${Number(doc.total).toFixed(2)}). It's left as a draft in Xero.`, true);
    }
    if (x.Status === "DRAFT" || x.Status === "SUBMITTED") {
      x = credit
        ? (await xero("POST", `/CreditNotes/${xeroId}`, { CreditNotes: [{ CreditNoteID: xeroId, Status: "AUTHORISED" }] })).CreditNotes[0]
        : (await xero("POST", `/Invoices/${xeroId}`, { Invoices: [{ InvoiceID: xeroId, Status: "AUTHORISED" }] })).Invoices[0];
    }
    // What the credit note took off its invoice (finalise worked it out), applied once.
    if (credit && Number(doc.credit_applied) > 0 && cents(x.RemainingCredit) === cents(x.Total)) {
      await xero("PUT", `/CreditNotes/${xeroId}/Allocations`, {
        Allocations: [{ Invoice: { InvoiceID: parentXeroId }, Amount: Number(doc.credit_applied), Date: doc.post_date }],
      });
    }
    await db.from("invoices")
      .update({ xero_invoice_id: xeroId, needs_xero_sync: false, xero_sync_status: "sent", xero_error: null })
      .eq("id", id);
  } catch (e) {
    await fail(db, "invoices", id, e);
  }
}

async function sendPayment(db: Db, s: XeroSettings, p: PaymentRow) {
  const inv = p.invoices;
  const credit = inv.doc_type === "credit_note";
  if (p.amount < 0) {
    await db.from("payments").update({
      xero_sync_status: "manual",
      xero_error: credit ? "Reversal of a refund. Record it in Xero by hand." : "Refund on an invoice. Xero doesn't take negative payments, so record it in Xero by hand.",
    }).eq("id", p.id).is("xero_payment_id", null);
    return;
  }
  let parentXeroId: string | null;
  try {
    parentXeroId = await invoiceXeroId(db, inv);
  } catch {
    return; // Xero unreachable; try next run
  }
  if (!parentXeroId) {
    if (inv.imported_id) await fail(db, "payments", p.id, new XeroError(`Invoice ${inv.invoice_number} isn't in Xero.`, true));
    return; // ours and not sent yet: the payment waits for it
  }

  const { data: claimed } = await db
    .from("payments")
    .update({ xero_sync_status: "sending", xero_error: null })
    .eq("id", p.id)
    .is("xero_payment_id", null)
    .or("xero_sync_status.is.null,xero_sync_status.eq.failed")
    .select("id");
  if (!claimed?.length) return;
  try {
    const payment = {
      ...(credit ? { CreditNote: { CreditNoteID: parentXeroId } } : { Invoice: { InvoiceID: parentXeroId } }),
      Account: { Code: setting(s, "payments_account") },
      Date: p.paid_on,
      Amount: Number(p.amount),
      Reference: (p.reference || p.method).slice(0, 255),
    };
    const x = (await xero("PUT", "/Payments", { Payments: [payment] })).Payments[0];
    await db.from("payments").update({ xero_payment_id: x.PaymentID, xero_sync_status: "sent", xero_error: null }).eq("id", p.id);
  } catch (e) {
    await fail(db, "payments", p.id, e);
  }
}

async function fail(db: Db, table: "invoices" | "payments", id: string, e: unknown) {
  const definite = !(e instanceof XeroError) || e.definite; // our own errors happen before anything is sent
  const msg = e instanceof Error ? e.message : String(e);
  await db.from(table).update({
    xero_sync_status: definite ? "failed" : "sending",
    xero_error: definite ? msg : `Not sure Xero got this (${msg}). Check Xero, then press Retry.`,
  }).eq("id", id);
}

type PaymentRow = {
  id: string; amount: number; paid_on: string; method: string; reference: string | null;
  invoices: { id: string; doc_type: string; invoice_number: string | null; xero_invoice_id: string | null; imported_id: string | null };
};

/**
 * Sends everything waiting. Safe to run any time and from anywhere (after a finalise or
 * payment, or the Send now button). Returns a one-line summary for the Xero page.
 */
export async function syncXero(): Promise<string> {
  if (!xeroConfigured()) return "Xero isn't connected.";
  const db = createAdminClient();
  const { data: branch, error: be } = await db.from("locations").select("id").eq("code", XERO_BRANCH).single();
  if (be) throw be;
  const s = await loadSettings(db, branch.id);
  const cutover = s["cutover_date"]?.trim();
  if (!cutover || !/^\d{4}-\d{2}-\d{2}$/.test(cutover)) return "Nothing sent: the cutover date isn't set.";

  try {
    await accessToken();
  } catch (e) {
    return e instanceof Error ? e.message : "Couldn't sign in to Xero.";
  }

  // Invoices before credit notes (a credit note needs its invoice in Xero).
  const { data: docs, error } = await db
    .from("invoices")
    .select("id, doc_type")
    .eq("location_id", branch.id)
    .eq("needs_xero_sync", true)
    .eq("voided", false)
    .is("imported_id", null)
    .is("xero_invoice_id", null)
    .not("finalised_at", "is", null)
    .gte("post_date", cutover)
    .or("xero_sync_status.is.null,xero_sync_status.eq.failed")
    .order("post_date")
    .limit(100);
  if (error) throw error;
  docs.sort((a, b) => Number(a.doc_type === "credit_note") - Number(b.doc_type === "credit_note"));
  for (const d of docs) await sendDocument(db, s, d.id);

  const { data: payments, error: pe } = await db
    .from("payments")
    .select("id, amount, paid_on, method, reference, invoices!inner(id, doc_type, invoice_number, xero_invoice_id, imported_id, finalised_at, voided)")
    .is("xero_payment_id", null)
    .is("imported_id", null)
    .gte("paid_on", cutover)
    .not("invoices.finalised_at", "is", null) // deposits wait until their job card is invoiced
    .eq("invoices.location_id", branch.id)
    .or("xero_sync_status.is.null,xero_sync_status.eq.failed")
    .order("created_at")
    .limit(200);
  if (pe) throw pe;
  for (const p of payments) await sendPayment(db, s, p as PaymentRow);

  return `Checked ${docs.length} invoice${docs.length === 1 ? "" : "s"} and ${payments.length} payment${payments.length === 1 ? "" : "s"}.`;
}
