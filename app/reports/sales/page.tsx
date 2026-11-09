import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { myBranches } from "@/lib/branch";
import { customerName, DATE, ddmmyyyy, money } from "@/lib/format";
import { requireStaff } from "@/lib/staff";
import { addDays, todayISO } from "@/lib/time";
import { PrintButton } from "../../invoices/[id]/print/print-button";

// Sales report, like WS's: finalised invoices and credit notes (credits negative) by post
// date, grouped by customer, from stored values only. Outside the app shell so it prints clean.
// Cost = sum of line unit cost x qty (WS's cost; new lines copy the product's cost).

export default function SalesReportPage({ searchParams }: PageProps<"/reports/sales">) {
  return (
    <Suspense fallback={<p className="p-8">Loading report…</p>}>
      <Report searchParams={searchParams} />
    </Suspense>
  );
}

const c = (n: number | string | null) => Math.round(Number(n ?? 0) * 100); // cents
const m = (cents: number) => money(cents / 100);
const gp = (profit: number, ex: number) => (ex ? ((profit / ex) * 100).toFixed(2) : "");

const num = "whitespace-nowrap px-1 py-1 text-right";
type Sums = { ex: number; gst: number; disc: number; total: number; cost: number; profit: number };
function Totals({ t, label, dark }: { t: Sums; label: string; dark?: boolean }) {
  return (
    <tr className={dark ? "bg-black font-bold text-white print:bg-black" : "border-t border-black"}>
      <td colSpan={5} className="px-1 py-1 text-right">{label}</td>
      <td className={num}>{m(t.ex)}</td><td className={num}>{m(t.gst)}</td><td className={num}>{m(t.disc)}</td>
      <td className={num}>{m(t.total)}</td><td className={num}>{m(t.cost)}</td><td className={num}>{m(t.profit)}</td>
      <td className={num}>{gp(t.profit, t.ex)}</td>
    </tr>
  );
}

async function Report({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") notFound();
  const sp = await searchParams;
  const branch = (await myBranches()).current!;
  const today = todayISO();
  let from = typeof sp.from === "string" && DATE.test(sp.from) ? sp.from : today;
  let to = typeof sp.to === "string" && DATE.test(sp.to) ? sp.to : today;
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -366)) from = addDays(to, -366); // a year at most

  type Row = {
    id: string; doc_type: string; invoice_number: string | null; post_date: string | null;
    subtotal: number; gst: number; total: number; discount_total: number;
    customers: { first_name: string | null; last_name: string | null; company_name: string | null } | null;
    vehicles: { rego: string | null } | null;
    invoice_lines: { quantity: number; unit_cost: number | null }[];
  };
  const rows: Row[] = [];
  for (let page = 0; ; page++) { // PostgREST returns at most 1,000 rows per request
    const { data, error } = await supabase
      .from("invoices")
      .select("id, doc_type, invoice_number, post_date, subtotal, gst, total, discount_total, customers(first_name, last_name, company_name), vehicles(rego), invoice_lines(quantity, unit_cost)")
      .in("doc_type", ["invoice", "credit_note"])
      .not("finalised_at", "is", null)
      .eq("voided", false)
      .gte("post_date", from)
      .lte("post_date", to)
      .order("invoice_number")
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data.length < 1000) break;
  }

  const lines = rows.map((r) => {
    const sign = r.doc_type === "credit_note" ? -1 : 1; // credit notes are stored positive
    const ex = sign * c(r.subtotal);
    const cost = sign * Math.round(r.invoice_lines.reduce((s, l) => s + Number(l.unit_cost ?? 0) * Number(l.quantity) * 100, 0));
    return {
      id: r.id, ref: r.invoice_number, date: r.post_date, type: sign < 0 ? "Credit" : "Invoice",
      customer: customerName(r.customers) || "Cash sale", rego: r.vehicles?.rego ?? "",
      ex, gst: sign * c(r.gst), disc: sign * c(r.discount_total), total: sign * c(r.total), cost, profit: ex - cost,
    };
  });
  const sum = (ls: typeof lines): Sums => ls.reduce((t, l) => ({ ex: t.ex + l.ex, gst: t.gst + l.gst, disc: t.disc + l.disc, total: t.total + l.total, cost: t.cost + l.cost, profit: t.profit + l.profit }),
    { ex: 0, gst: 0, disc: 0, total: 0, cost: 0, profit: 0 });
  const groups = [...Map.groupBy(lines, (l) => l.customer)].sort(([a], [b]) => a.localeCompare(b, "en-AU", { sensitivity: "base" }));
  const grand = sum(lines);
  const monthStart = today.slice(0, 8) + "01";
  const lastMonthEnd = addDays(monthStart, -1);
  const presets = [
    ["Today", today, today],
    ["Past 7 days", addDays(today, -6), today],
    ["Month to date", monthStart, today],
    ["Last month", lastMonthEnd.slice(0, 8) + "01", lastMonthEnd],
  ] as const;

  return (
    <div className="mx-auto w-full max-w-6xl bg-white p-6 text-xs text-black print:max-w-none print:p-[10mm]">
      <style>{"@page { size: A4 landscape; margin: 0; }"}</style>
      <div className="mb-4 grid gap-3 text-sm print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard" className="text-accent hover:underline">← Dashboard</Link>
          <PrintButton title={`Sales report ${ddmmyyyy(from)} to ${ddmmyyyy(to)} - ${branch.business_name} ${branch.name}`} />
          {presets.map(([label, f, t]) => (
            <Link key={label} href={`/reports/sales?from=${f}&to=${t}`}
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
          <div className="text-xl text-accent">Sales Report</div>
          <div className="text-muted">From: {ddmmyyyy(from)} To: {ddmmyyyy(to)}</div>
        </div>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[56rem] border-collapse">
          <thead>
            <tr className="bg-accent text-left text-white print:bg-accent">
              <th className="px-1 py-1">Ref</th><th className="px-1 py-1">Date</th><th className="px-1 py-1">Type</th>
              <th className="px-1 py-1">Customer</th><th className="px-1 py-1">Rego</th>
              <th className={num}>Ex GST</th><th className={num}>GST</th><th className={num}>Discount</th><th className={num}>Total</th>
              <th className={num}>Cost ex GST</th><th className={num}>Profit</th><th className={num}>GP%</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={12} className="py-4 text-center text-muted">No sales in this period.</td></tr>}
            {groups.map(([customer, ls]) => [
              <tr key={`${customer}-h`} className="bg-gray-300 print:bg-gray-300"><td colSpan={12} className="px-1 py-1 font-bold">{customer}</td></tr>,
              ...ls.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-1 py-1"><Link href={`/jobs/${l.id}`} className="hover:underline">{l.ref}</Link></td>
                  <td className="whitespace-nowrap px-1 py-1">{ddmmyyyy(l.date)}</td><td className="px-1 py-1">{l.type}</td>
                  <td className="px-1 py-1">{l.customer}</td><td className="px-1 py-1">{l.rego}</td>
                  <td className={num}>{m(l.ex)}</td><td className={num}>{m(l.gst)}</td><td className={num}>{m(l.disc)}</td>
                  <td className={num}>{m(l.total)}</td><td className={num}>{m(l.cost)}</td><td className={num}>{m(l.profit)}</td>
                  <td className={num}>{gp(l.profit, l.ex)}</td>
                </tr>
              )),
              <Totals key={`${customer}-t`} t={sum(ls)} label={`${customer} total:`} />,
            ])}
          </tbody>
          {lines.length > 0 && <tfoot><Totals t={grand} label={`Grand total (${lines.length}):`} dark /></tfoot>}
        </table>
      </div>
      <p className="mt-2 text-muted">Printed {ddmmyyyy(today)}. Finalised invoices and credit notes by invoice date; credits shown negative. Cost is what each line&apos;s cost price was when it was added.</p>
    </div>
  );
}
