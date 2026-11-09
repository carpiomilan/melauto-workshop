import { Suspense } from "react";
import { notFound } from "next/navigation";
import { customerName, money, UUID } from "@/lib/format";
import { requireStaff } from "@/lib/staff";
import { todayISO } from "@/lib/time";
import { PrintButton } from "./print-button";
import { groupLines } from "../../../(app)/jobs/statuses";

// A printable tax invoice, outside the app shell so it prints clean. Prints stored values
// only (never recalculated), including imported WS invoices. An open job card prints as an
// estimate and an open quote as a quote: not tax invoices, totals are the sum of the lines.

const ddmmyyyy = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");

export default function PrintInvoicePage({ params }: PageProps<"/invoices/[id]/print">) {
  return (
    <Suspense fallback={<p className="p-8">Loading invoice…</p>}>
      <Invoice params={params} />
    </Suspense>
  );
}

async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, staff } = await requireStaff();
  if (!staff) notFound();

  const { data: inv, error } = await supabase
    .from("invoices")
    .select("*, customers(*), vehicles(rego, make, model, year, vin, next_service, next_service_km), invoice_lines(*), locations(business_name, abn, address, phone, email, website, payment_note)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!inv) notFound();
  const open = !inv.finalised_at;
  if (open && (inv.voided || inv.doc_type === "credit_note")) notFound(); // draft credit notes aren't for customers

  const lines = [...inv.invoice_lines].sort((a, b) => a.line_no - b.line_no);
  const c = inv.customers;
  const v = inv.vehicles;
  const isCredit = inv.doc_type === "credit_note";
  const title = open ? (inv.doc_type === "quote" ? "Quote" : "Estimate") : isCredit ? "Adjustment note" : "Tax invoice";
  const number = open ? inv.job_card_number : inv.invoice_number;
  // Open documents have no stored totals yet (finalise stores them): show the lines' sum.
  const sum = (k: "line_subtotal" | "line_gst" | "line_amount") => lines.reduce((t, l) => t + Math.round(Number(l[k] ?? 0) * 100), 0) / 100;
  const totals = open
    ? { subtotal: sum("line_subtotal"), gst: sum("line_gst"), total: sum("line_amount"), discount: 0, rounding: 0 }
    : { subtotal: inv.subtotal, gst: inv.gst, total: inv.total, discount: inv.discount_total, rounding: inv.rounding };
  // Credit note: the invoice it adjusts. Invoice: what credit notes took off it.
  const { data: related, error: relatedError } = isCredit
    ? await supabase.from("invoices").select("invoice_number, post_date, credit_applied").eq("id", inv.credit_note_for_id ?? "")
    : await supabase.from("invoices").select("invoice_number, post_date, credit_applied").eq("credit_note_for_id", id).not("finalised_at", "is", null);
  if (relatedError) throw relatedError;
  const credited = isCredit ? Number(inv.credit_applied) : related.reduce((s, r) => s + Number(r.credit_applied), 0);
  // The branch's own details (each branch has its own ABN); set by the developers in public.locations.
  const b = inv.locations!;
  const BUSINESS = { name: b.business_name, abn: b.abn, address: b.address, phone: b.phone, email: b.email, website: b.website, paymentNote: b.payment_note };
  const missing = (["abn", "address", "phone"] as const).filter((k) => !BUSINESS[k]);
  const paid = Number(inv.total) - Number(inv.balance_due) - credited;
  // ATO: when taxable and GST-free items are mixed, the invoice must show which are which.
  const isGstFree = (l: { line_gst: number | null; line_amount: number }) => Number(l.line_gst) === 0 && Number(l.line_amount) !== 0;
  const anyGstFree = lines.some(isGstFree);
  const paidInFull = !open && !isCredit && !inv.voided && Number(inv.total) > 0 && Number(inv.balance_due) === 0;
  const custAddress = c ? [c.address1, [c.suburb, c.state, c.postcode].filter(Boolean).join(" ")].filter(Boolean) : [];

  return (
    <div className="mx-auto w-full max-w-3xl bg-white p-8 text-sm text-black print:max-w-none print:p-[15mm]">
      {/* No page margins, so the browser has nowhere to print its own URL/date/title
          header and footer; the 15mm padding above puts the margin back. */}
      <style>{"@page { size: A4; margin: 0; }"}</style>
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton title={`${title} ${number} - ${BUSINESS.name}`} />
        <span className="text-muted">Use “Save as PDF” in the print dialog to email it.</span>
        {missing.length > 0 && (
          <p role="alert" className="w-full rounded border border-amber-300 bg-amber-50 p-2">
            Missing business {missing.join(", ")} (the developers set it for this branch). A tax invoice must show the ABN.
          </p>
        )}
      </div>

      <header className="flex flex-wrap justify-between gap-4 border-b-2 border-black pb-4">
        <div>
          <div className="text-xl font-bold">{BUSINESS.name}</div>
          {BUSINESS.abn && <div>ABN {BUSINESS.abn}</div>}
          {BUSINESS.address && <div>{BUSINESS.address}</div>}
          {BUSINESS.phone && <div>Ph {BUSINESS.phone}</div>}
          {BUSINESS.email && <div>{BUSINESS.email}</div>}
          {BUSINESS.website && <div>{BUSINESS.website}</div>}
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold uppercase">{title}</div>
          <div>No. <strong>{number}</strong></div>
          <div>Date {ddmmyyyy(open ? todayISO() : inv.post_date)}</div>
          {isCredit && related[0] && <div>For tax invoice {related[0].invoice_number} of {ddmmyyyy(related[0].post_date)}</div>}
          {inv.voided && <div className="mt-1 text-lg font-bold text-red-700">VOID</div>}
          {paidInFull && <div className="mt-1 inline-block rounded border-2 border-emerald-700 px-2 text-lg font-bold text-emerald-700">PAID</div>}
        </div>
      </header>

      <section className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs font-bold uppercase text-muted">{open ? "Customer" : "Bill to"}</div>
          <div className="font-bold">{customerName(c) || "Cash sale"}</div>
          {custAddress.map((l) => <div key={l}>{l}</div>)}
          {(c?.mobile || c?.phone) && <div>Ph {[c.mobile, c.phone].filter(Boolean).join(" · ")}</div>}
          {c?.email && <div>{c.email}</div>}
          {c?.abn && <div>ABN {c.abn}</div>}
          {inv.customer_order_number && <div>Order no. {inv.customer_order_number}</div>}
        </div>
        {v && (
          <div>
            <div className="text-xs font-bold uppercase text-muted">Vehicle</div>
            <div className="font-bold">{v.rego ?? "No rego"}</div>
            <div>{[v.year, v.make, v.model].filter(Boolean).join(" ")}</div>
            {v.vin && <div>VIN {v.vin}</div>}
            {inv.odometer && <div>Odometer {inv.odometer.toLocaleString("en-AU")} km</div>}
            {(v.next_service || v.next_service_km) && (
              <div className="mt-1 font-bold">
                Next service due {[v.next_service && ddmmyyyy(v.next_service), v.next_service_km && `${v.next_service_km.toLocaleString("en-AU")} km`].filter(Boolean).join(" or ")}
              </div>
            )}
          </div>
        )}
      </section>

      {inv.description && <p className="mt-4"><strong>Work:</strong> {inv.description}</p>}
      {inv.notes && <p className="mt-2 whitespace-pre-wrap">{inv.notes}</p>}

      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1 pr-2">Item</th>
            <th className="py-1 pr-2">Description</th>
            <th className="py-1 pr-2 text-right">Qty</th>
            <th className="py-1 pr-2 text-right">Unit price{inv.price_includes_tax ? " (inc GST)" : " (ex GST)"}</th>
            <th className="py-1 pr-2 text-right">GST</th>
            <th className="py-1 text-right">Total</th>
          </tr>
        </thead>
        {groupLines(lines).map((g) => (
          <tbody key={g.type} className="break-inside-avoid-page">
            <tr className="bg-gray-200 print:bg-gray-200"><td colSpan={6} className="px-1 py-0.5 text-xs font-bold uppercase">{g.label}</td></tr>
            {g.lines.map((l) => (
              <tr key={l.id} className="border-b border-gray-300 align-top">
                <td className="code py-1 pr-2 text-muted"><div className="code-wrap">{l.item_code}</div></td>
                <td className="py-1 pr-2">
                  {l.description}{isGstFree(l) && " *"}
                  {l.comment && <div className="mt-0.5 whitespace-pre-wrap text-xs italic">{l.comment}</div>}
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">{Number(l.quantity)}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">{money(l.unit_price)}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">{l.line_gst === null ? "" : money(l.line_gst)}</td>
                <td className="whitespace-nowrap py-1 text-right">{money(l.line_amount)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={5} className="py-1 pr-2 text-right font-bold">{g.label} total</td>
              <td className="whitespace-nowrap py-1 text-right font-bold">{money(g.lines.reduce((t, l) => t + Math.round(Number(l.line_amount) * 100), 0) / 100)}</td>
            </tr>
          </tbody>
        ))}
      </table>

      <div className="mt-4 ml-auto grid w-72 grid-cols-2 gap-1">
        <span>Subtotal (ex GST)</span><span className="text-right">{money(totals.subtotal)}</span>
        {Number(totals.discount) !== 0 && (<><span>Discount</span><span className="text-right">−{money(totals.discount)}</span></>)}
        <span>GST</span><span className="text-right">{money(totals.gst)}</span>
        {Number(totals.rounding) !== 0 && (<><span>Rounding</span><span className="text-right">{money(totals.rounding)}</span></>)}
        <span className="border-t border-black pt-1 font-bold">{isCredit ? "Total credit" : "Total"} {inv.price_includes_tax ? "(inc GST)" : ""}</span>
        <span className="border-t border-black pt-1 text-right font-bold">{money(totals.total)}</span>
        {!open && (
          <>
            {credited > 0 && (<><span>{isCredit ? "Taken off invoice" : "Credited"}</span><span className="text-right">{money(credited)}</span></>)}
            <span>{isCredit ? "Refunded" : "Paid"}</span><span className="text-right">{money(paid)}</span>
            <span className="font-bold">{isCredit ? "Refund owed" : "Balance due"}</span><span className="text-right font-bold">{money(inv.balance_due)}</span>
          </>
        )}
      </div>
      {open && <p className="mt-4 font-bold">This is {inv.doc_type === "quote" ? "a quote" : "an estimate"}, not a tax invoice. A tax invoice is issued when the work is invoiced.</p>}

      {anyGstFree && <p className="mt-2 text-xs">* GST-free item</p>}
      {BUSINESS.paymentNote && <p className="mt-6 whitespace-pre-wrap">{BUSINESS.paymentNote}</p>}
    </div>
  );
}
