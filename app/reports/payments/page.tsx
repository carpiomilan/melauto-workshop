import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { myBranches } from "@/lib/branch";
import { customerName, DATE, ddmmyyyy, money } from "@/lib/format";
import { requireStaff } from "@/lib/staff";
import { addDays, todayISO } from "@/lib/time";
import { PAYMENT_METHODS } from "../../(app)/jobs/statuses";
import { PrintButton } from "../../invoices/[id]/print/print-button";

// Payment reconciliation (WS: "Payment Reconciliation"): money taken per day by payment
// method, for the cash-up and banking, then every payment by method. Refunds are negative;
// deposits on open job cards count on the day they were taken. Stored payments only. The
// current branch only (RLS). Outside the app shell so it prints clean.

export default function PaymentsReportPage({ searchParams }: PageProps<"/reports/payments">) {
  return (
    <Suspense fallback={<p className="p-8">Loading report…</p>}>
      <Report searchParams={searchParams} />
    </Suspense>
  );
}

const c = (n: number | string | null) => Math.round(Number(n ?? 0) * 100);
const m = (cents: number) => money(cents / 100);
const num = "whitespace-nowrap px-1 py-1 text-right";

async function Report({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") notFound();
  const branch = (await myBranches()).current!;
  const sp = await searchParams;
  const today = todayISO();
  let from = typeof sp.from === "string" && DATE.test(sp.from) ? sp.from : today;
  let to = typeof sp.to === "string" && DATE.test(sp.to) ? sp.to : today;
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -366)) from = addDays(to, -366);

  type Row = {
    id: string; paid_on: string; amount: number; method: string; reference: string | null;
    invoices: { id: string; doc_type: string; invoice_number: string | null; job_card_number: string | null; finalised_at: string | null;
      customers: { first_name: string | null; last_name: string | null; company_name: string | null } | null } | null;
  };
  const rows: Row[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from("payments")
      .select("id, paid_on, amount, method, reference, invoices(id, doc_type, invoice_number, job_card_number, finalised_at, customers(first_name, last_name, company_name))")
      .gte("paid_on", from)
      .lte("paid_on", to)
      .order("paid_on")
      .order("created_at")
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data.length < 1000) break;
  }

  // Methods actually used, in the app's order.
  const methods = PAYMENT_METHODS.filter(([k]) => rows.some((r) => r.method === k));
  const days = [...new Set(rows.map((r) => r.paid_on))];
  const cell = (day: string | null, method: string | null) =>
    rows.filter((r) => (day === null || r.paid_on === day) && (method === null || r.method === method)).reduce((t, r) => t + c(r.amount), 0);
  const presets = [
    ["Today", today, today],
    ["Yesterday", addDays(today, -1), addDays(today, -1)],
    ["Past 7 days", addDays(today, -6), today],
    ["Month to date", today.slice(0, 8) + "01", today],
  ] as const;

  return (
    <div className="mx-auto w-full max-w-5xl bg-white p-6 text-xs text-black print:max-w-none print:p-[10mm]">
      <style>{"@page { size: A4; margin: 0; }"}</style>
      <div className="mb-4 grid gap-3 text-sm print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/reports" className="text-accent hover:underline">← Reports</Link>
          <PrintButton title={`Payments ${ddmmyyyy(from)} to ${ddmmyyyy(to)} - ${branch.business_name} ${branch.name}`} />
          {presets.map(([label, f, t]) => (
            <Link key={label} href={`/reports/payments?from=${f}&to=${t}`}
              className={`rounded border px-2 py-1 ${f === from && t === to ? "border-accent bg-teal-50 font-bold" : "border-line hover:bg-canvas"}`}>{label}</Link>
          ))}
        </div>
        <form className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">From <input type="date" name="from" defaultValue={from} className="rounded border border-line px-2 py-1" /></label>
          <label className="flex flex-col gap-1">To <input type="date" name="to" defaultValue={to} className="rounded border border-line px-2 py-1" /></label>
          <button className="rounded border border-line bg-white px-3 py-1 hover:bg-canvas">Show</button>
        </form>
      </div>

      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="text-base font-bold">{branch.business_name} <span className="font-normal text-muted">· {branch.name}</span></div>
        <div className="text-right">
          <div className="text-xl text-accent">Payment Reconciliation</div>
          <div className="text-muted">From: {ddmmyyyy(from)} To: {ddmmyyyy(to)}</div>
        </div>
      </header>

      {rows.length === 0 ? (
        <p className="py-4 text-center text-muted">No payments in this period.</p>
      ) : (
        <>
          <h2 className="mb-1 font-bold">Taken per day</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse">
              <thead>
                <tr className="bg-accent text-left text-white print:bg-accent">
                  <th className="px-1 py-1">Date</th>
                  {methods.map(([k, label]) => <th key={k} className={num}>{label}</th>)}
                  <th className={num}>Total</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d} className="border-b border-gray-300">
                    <td className="whitespace-nowrap px-1 py-1">{ddmmyyyy(d)}</td>
                    {methods.map(([k]) => <td key={k} className={num}>{cell(d, k) ? m(cell(d, k)) : ""}</td>)}
                    <td className={`${num} font-bold`}>{m(cell(d, null))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-black font-bold text-white print:bg-black">
                  <td className="px-1 py-1">Total</td>
                  {methods.map(([k]) => <td key={k} className={num}>{m(cell(null, k))}</td>)}
                  <td className={num}>{m(cell(null, null))}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <h2 className="mt-5 mb-1 font-bold">Payments</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse">
              <thead>
                <tr className="border-b border-black text-left">
                  <th className="px-1 py-1">Date</th><th className="px-1 py-1">Invoice / job</th><th className="px-1 py-1">Customer</th>
                  <th className="px-1 py-1">Reference</th><th className={num}>Amount</th>
                </tr>
              </thead>
              {methods.map(([k, label]) => (
                <tbody key={k} className="break-inside-avoid-page">
                  <tr className="bg-gray-200 print:bg-gray-200"><td colSpan={5} className="px-1 py-0.5 font-bold uppercase">{label}</td></tr>
                  {rows.filter((r) => r.method === k).map((r) => {
                    const inv = r.invoices;
                    const open = inv && !inv.finalised_at;
                    return (
                      <tr key={r.id} className="border-b border-gray-300">
                        <td className="whitespace-nowrap px-1 py-1">{ddmmyyyy(r.paid_on)}</td>
                        <td className="px-1 py-1">
                          {inv && <Link href={`/jobs/${inv.id}`} className="hover:underline">
                            {inv.doc_type === "credit_note" ? "Credit " : ""}{(open ? inv.job_card_number : inv.invoice_number) ?? ""}
                          </Link>}
                          {open && <span className="ml-1 text-muted">(deposit)</span>}
                        </td>
                        <td className="px-1 py-1">{customerName(inv?.customers ?? null) || "Cash sale"}</td>
                        <td className="px-1 py-1">{r.reference ?? ""}</td>
                        <td className={num}>{m(c(r.amount))}</td>
                      </tr>
                    );
                  })}
                  <tr><td colSpan={4} className="px-1 py-1 text-right font-bold">{label} total</td><td className={`${num} font-bold`}>{m(cell(null, k))}</td></tr>
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}
      <p className="mt-2 text-muted">Printed {ddmmyyyy(today)}. Refunds are negative. Deposits count on the day they were taken.</p>
    </div>
  );
}
