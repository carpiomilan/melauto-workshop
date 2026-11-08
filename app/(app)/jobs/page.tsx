import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, money, vehicleName } from "@/lib/format";
import { dateOf, formatTime } from "@/lib/time";
import { STATUS_BADGE, STATUS_LABEL } from "./statuses";

const TABS = [
  ["jobs", "Open Jobs"],
  ["quotes", "Quotes"],
  ["bookings", "Bookings"],
  ["invoices", "Invoices"],
] as const;

type Tab = (typeof TABS)[number][0];

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const { supabase } = await requireStaff();
  const { tab: rawTab } = await searchParams;
  const tab: Tab = TABS.some(([t]) => t === rawTab) ? (rawTab as Tab) : "jobs";

  const [jobsRes, quotesRes, bookingsRes, invoicesRes] = await Promise.all([
    tab === "jobs"
      ? supabase
          .from("invoices")
          .select("id, doc_type, job_card_number, job_status, description, created_at, customer_id, vehicle_id, customers(first_name, last_name, company_name), vehicles(rego, make, model)")
          .eq("doc_type", "invoice")
          .is("finalised_at", null)
          .eq("voided", false)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
    tab === "quotes"
      ? supabase
          .from("invoices")
          .select("id, doc_type, job_card_number, job_status, description, created_at, customer_id, vehicle_id, customers(first_name, last_name, company_name), vehicles(rego, make, model)")
          .eq("doc_type", "quote")
          .is("finalised_at", null)
          .eq("voided", false)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
    tab === "bookings"
      ? supabase
          .from("bookings")
          .select("id, starts_at, title, invoice_id, customer_id, vehicle_id, staff(full_name), customers(first_name, last_name, company_name), vehicles(rego, make, model)")
          .is("cancelled_at", null)
          .order("starts_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
    tab === "invoices"
      ? supabase
          .from("invoices")
          .select("id, doc_type, invoice_number, job_card_number, post_date, total, balance_due, voided, customer_id, vehicle_id, customers(first_name, last_name, company_name), vehicles(rego, make, model)")
          .not("finalised_at", "is", null)
          .order("post_date", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);

  for (const r of [jobsRes, quotesRes, bookingsRes, invoicesRes]) if (r.error) throw r.error;

  const ddmmyyyy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
  const btn = "border border-line px-3 py-1";

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-3 border-t-2 border-t-accent bg-panel-head px-4 py-2">
        <h1 className="text-lg font-bold">Transaction Centre</h1>
        <div className="ml-auto flex flex-wrap text-sm" role="tablist" aria-label="Transaction tabs">
          {TABS.map(([key, label], i) => (
            <Link
              key={key}
              href={key === "jobs" ? "/jobs" : `/jobs?tab=${key}`}
              role="tab"
              aria-selected={tab === key}
              className={`${btn} ${i > 0 ? "border-l-0" : "rounded-l"} ${i === TABS.length - 1 ? "rounded-r" : ""} ${
                tab === key ? "bg-btn-active font-bold" : "bg-btn hover:bg-btn-active"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
        <Link href="/bookings/new" className="rounded bg-accent px-3 py-1 text-sm text-white hover:bg-accent-dark">
          + New booking
        </Link>
      </div>

      {tab === "bookings" && (
        bookingsRes.data!.length === 0 ? (
          <p className="p-4 text-sm text-muted">No bookings yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-2">Date / Time</th>
                  <th className="px-4 py-2">Vehicle</th>
                  <th className="px-4 py-2">Customer</th>
                  <th className="px-4 py-2">Mechanic</th>
                  <th className="px-4 py-2">Job card</th>
                </tr>
              </thead>
              <tbody>
                {bookingsRes.data!.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                    <td className="whitespace-nowrap px-4 py-2">
                      <Link href={`/bookings/${b.id}`} className="font-bold text-accent hover:underline">
                        {ddmmyyyy(dateOf(b.starts_at))} · {formatTime(b.starts_at)}
                      </Link>
                      {b.title && <div className="min-w-48 whitespace-normal text-muted">{b.title}</div>}
                    </td>
                    <td className="px-4 py-2">
                      {b.vehicle_id && b.vehicles ? (
                        <Link href={`/vehicles/${b.vehicle_id}`} className="text-accent hover:underline">{vehicleName(b.vehicles)}</Link>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-2">
                      {b.customer_id && b.customers ? (
                        <Link href={`/customers/${b.customer_id}`} className="text-accent hover:underline">{customerName(b.customers)}</Link>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-2">{b.staff?.full_name ?? <span className="whitespace-nowrap">Unassigned</span>}</td>
                    <td className="px-4 py-2">
                      {b.invoice_id ? (
                        <Link href={`/jobs/${b.invoice_id}`} className="rounded border border-accent px-2 py-0.5 text-xs text-accent hover:bg-teal-50">
                          Open job
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {(tab === "jobs" || tab === "quotes") && (() => {
        const list = tab === "jobs" ? jobsRes.data! : quotesRes.data!;
        if (list.length === 0) {
          return (
            <p className="p-4 text-sm text-muted">
              {tab === "jobs" ? "No open jobs. Open a job card from a booking in the diary." : "No open quotes."}
            </p>
          );
        }
        return (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-2">{tab === "quotes" ? "Quote" : "Job"}</th>
                  <th className="px-4 py-2">Vehicle</th>
                  <th className="px-4 py-2">Customer</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Opened</th>
                </tr>
              </thead>
              <tbody>
                {list.map((j) => (
                  <tr key={j.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                    <td className="px-4 py-2">
                      <Link href={`/jobs/${j.id}`} className="font-bold text-accent hover:underline">
                        {j.job_card_number ?? (tab === "quotes" ? "Quote" : "Job card")}
                      </Link>
                      {j.description && <div className="text-muted">{j.description}</div>}
                    </td>
                    <td className="px-4 py-2">
                      {j.vehicle_id && j.vehicles ? (
                        <Link href={`/vehicles/${j.vehicle_id}`} className="text-accent hover:underline">{vehicleName(j.vehicles)}</Link>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-2">
                      {j.customer_id && j.customers ? (
                        <Link href={`/customers/${j.customer_id}`} className="text-accent hover:underline">{customerName(j.customers)}</Link>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-2">
                      <span className={`inline-block rounded px-2 py-0.5 text-xs ${STATUS_BADGE[j.job_status] ?? "bg-canvas"}`}>
                        {STATUS_LABEL[j.job_status] ?? j.job_status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{ddmmyyyy(dateOf(j.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })()}

      {tab === "invoices" && (
        invoicesRes.data!.length === 0 ? (
          <p className="p-4 text-sm text-muted">No finalised invoices yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-2">Invoice</th>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Customer</th>
                  <th className="px-4 py-2">Vehicle</th>
                  <th className="px-4 py-2 text-right">Total</th>
                  <th className="px-4 py-2 text-right">Balance</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {invoicesRes.data!.map((inv) => {
                  const owing = !inv.voided && Number(inv.balance_due) > 0;
                  return (
                    <tr key={inv.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                      <td className="px-4 py-2">
                        <Link href={`/jobs/${inv.id}`} className="font-bold text-accent hover:underline">
                          {inv.doc_type === "credit_note" ? `Credit ${inv.invoice_number ?? ""}` : `Invoice ${inv.invoice_number ?? inv.job_card_number ?? ""}`}
                        </Link>
                        {inv.voided && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">Voided</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2">{ddmmyyyy(inv.post_date)}</td>
                      <td className="px-4 py-2">
                        {inv.customer_id && inv.customers ? (
                          <Link href={`/customers/${inv.customer_id}`} className="text-accent hover:underline">{customerName(inv.customers)}</Link>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-2">
                        {inv.vehicle_id && inv.vehicles ? (
                          <Link href={`/vehicles/${inv.vehicle_id}`} className="text-accent hover:underline">{vehicleName(inv.vehicles)}</Link>
                        ) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">{money(inv.total)}</td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">
                        {inv.voided ? (
                          <span className="text-xs text-muted">—</span>
                        ) : owing && inv.doc_type === "credit_note" ? (
                          <span className="text-xs font-bold text-amber-700">Refund due {money(inv.balance_due)}</span>
                        ) : owing ? (
                          <span className="font-bold text-red-700">{money(inv.balance_due)}</span>
                        ) : (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-800">Paid</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <a href={`/invoices/${inv.id}/print`} target="_blank" className="rounded border border-accent px-2 py-0.5 text-xs text-accent hover:bg-teal-50">
                          Print
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
    </section>
  );
}
