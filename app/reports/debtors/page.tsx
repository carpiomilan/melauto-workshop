import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { myBranches } from "@/lib/branch";
import { customerName, DATE, ddmmyyyy, money } from "@/lib/format";
import { requireStaff } from "@/lib/staff";
import { addDays, todayISO } from "@/lib/time";
import { PrintButton } from "../../invoices/[id]/print/print-button";

// Outstanding customer balances (WS: "Outstanding Customer Balances"), aged by invoice date
// as at a chosen date: current (0–30 days), 31–60, 61–90, over 90. Finalised invoices with a
// balance owing, less refunds owed on credit notes. Stored balances only (never recomputed).
// The current branch only (RLS). Outside the app shell so it prints clean.

export default function DebtorsPage({ searchParams }: PageProps<"/reports/debtors">) {
  return (
    <Suspense fallback={<p className="p-8">Loading report…</p>}>
      <Report searchParams={searchParams} />
    </Suspense>
  );
}

const c = (n: number | string | null) => Math.round(Number(n ?? 0) * 100);
const m = (cents: number) => (cents === 0 ? "" : money(cents / 100));
const BUCKETS = ["Current", "31–60 days", "61–90 days", "Over 90 days"] as const;
const num = "whitespace-nowrap px-1 py-1 text-right";

async function Report({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") notFound();
  const branch = (await myBranches()).current!;
  const sp = await searchParams;
  const today = todayISO();
  const asAt = typeof sp.at === "string" && DATE.test(sp.at) ? sp.at : today;

  type Row = {
    id: string; doc_type: string; invoice_number: string | null; post_date: string | null; total: number; balance_due: number;
    customer_id: string | null; customers: { first_name: string | null; last_name: string | null; company_name: string | null; mobile: string | null; phone: string | null } | null;
    vehicles: { rego: string | null } | null;
  };
  const rows: Row[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from("invoices")
      .select("id, doc_type, invoice_number, post_date, total, balance_due, customer_id, customers(first_name, last_name, company_name, mobile, phone), vehicles(rego)")
      .in("doc_type", ["invoice", "credit_note"])
      .not("finalised_at", "is", null)
      .eq("voided", false)
      .gt("balance_due", 0)
      .lte("post_date", asAt)
      .order("post_date")
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data.length < 1000) break;
  }

  const bucketOf = (d: string | null) => {
    const days = d ? Math.round((Date.parse(asAt) - Date.parse(d)) / 86_400_000) : 0;
    return days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3;
  };
  const lines = rows.map((r) => {
    const amount = (r.doc_type === "credit_note" ? -1 : 1) * c(r.balance_due); // refund owed reduces what they owe
    const b = bucketOf(r.post_date);
    return { ...r, amount, buckets: BUCKETS.map((_, i) => (i === b ? amount : 0)), days: r.post_date ? Math.round((Date.parse(asAt) - Date.parse(r.post_date)) / 86_400_000) : 0 };
  });
  const sum = (ls: typeof lines) => BUCKETS.map((_, i) => ls.reduce((t, l) => t + l.buckets[i], 0));
  const groups = [...Map.groupBy(lines, (l) => l.customer_id ?? "none")]
    .map(([, ls]) => ({ name: customerName(ls[0].customers) || "Cash sale", phone: ls[0].customers?.mobile || ls[0].customers?.phone || "", ls }))
    .sort((a, b) => a.name.localeCompare(b.name, "en-AU", { sensitivity: "base" }));
  const grand = sum(lines);
  const total = (t: number[]) => t.reduce((a, b) => a + b, 0);

  return (
    <div className="mx-auto w-full max-w-6xl bg-white p-6 text-xs text-black print:max-w-none print:p-[10mm]">
      <style>{"@page { size: A4 landscape; margin: 0; }"}</style>
      <div className="mb-4 flex flex-wrap items-end gap-3 text-sm print:hidden">
        <Link href="/reports" className="text-accent hover:underline">← Reports</Link>
        <PrintButton title={`Outstanding balances ${ddmmyyyy(asAt)} - ${branch.business_name} ${branch.name}`} />
        <form className="flex items-end gap-2">
          <label className="flex flex-col gap-1">As at <input type="date" name="at" defaultValue={asAt} max={today} className="rounded border border-line px-2 py-1" /></label>
          <button className="rounded border border-line bg-white px-3 py-1 hover:bg-canvas">Show</button>
        </form>
        {asAt !== today && <Link href="/reports/debtors" className="text-accent hover:underline">Today</Link>}
        <span className="text-muted">Earlier dates show invoices up to then, with today&apos;s balances.</span>
      </div>

      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="text-base font-bold">{branch.business_name} <span className="font-normal text-muted">· {branch.name}</span></div>
        <div className="text-right">
          <div className="text-xl text-accent">Outstanding Customer Balances</div>
          <div className="text-muted">As at {ddmmyyyy(asAt)}</div>
        </div>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[52rem] border-collapse">
          <thead>
            <tr className="bg-accent text-left text-white print:bg-accent">
              <th className="px-1 py-1">Invoice</th><th className="px-1 py-1">Date</th><th className="px-1 py-1">Rego</th>
              <th className={num}>Days</th><th className={num}>Invoice total</th>
              {BUCKETS.map((b) => <th key={b} className={num}>{b}</th>)}
              <th className={num}>Owing</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={10} className="py-4 text-center text-muted">Nothing owing.</td></tr>}
            {groups.map((g) => [
              <tr key={`${g.name}-h`} className="bg-gray-300 print:bg-gray-300">
                <td colSpan={10} className="px-1 py-1 font-bold">{g.name}{g.phone && <span className="ml-2 font-normal">{g.phone}</span>}</td>
              </tr>,
              ...g.ls.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-1 py-1"><Link href={`/jobs/${l.id}`} className="hover:underline">{l.doc_type === "credit_note" ? "Credit " : ""}{l.invoice_number}</Link></td>
                  <td className="whitespace-nowrap px-1 py-1">{ddmmyyyy(l.post_date)}</td>
                  <td className="px-1 py-1">{l.vehicles?.rego ?? ""}</td>
                  <td className={num}>{l.days}</td>
                  <td className={num}>{money(l.total)}</td>
                  {l.buckets.map((v, i) => <td key={i} className={num}>{m(v)}</td>)}
                  <td className={`${num} font-bold`}>{money(l.amount / 100)}</td>
                </tr>
              )),
              <tr key={`${g.name}-t`} className="border-t border-black">
                <td colSpan={5} className="px-1 py-1 text-right">{g.name} total:</td>
                {sum(g.ls).map((v, i) => <td key={i} className={num}>{m(v)}</td>)}
                <td className={`${num} font-bold`}>{money(total(sum(g.ls)) / 100)}</td>
              </tr>,
            ])}
          </tbody>
          {lines.length > 0 && (
            <tfoot>
              <tr className="bg-black font-bold text-white print:bg-black">
                <td colSpan={5} className="px-1 py-1 text-right">Total owing ({groups.length} customer{groups.length === 1 ? "" : "s"}):</td>
                {grand.map((v, i) => <td key={i} className={num}>{money(v / 100)}</td>)}
                <td className={num}>{money(total(grand) / 100)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="mt-2 text-muted">
        Printed {ddmmyyyy(today)}. Age is days since the invoice date. Refunds owed on credit notes are shown negative.
        {" "}Over 90 days means invoiced before {ddmmyyyy(addDays(asAt, -90))}.
      </p>
    </div>
  );
}
