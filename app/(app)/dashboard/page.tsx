import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, money, vehicleName } from "@/lib/format";
import { addDays, formatDay, formatTime, todayISO, zoned } from "@/lib/time";
import { STATUS_BADGE, STATUS_LABEL } from "../jobs/statuses";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "flex items-center justify-between border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";

export default async function DashboardPage() {
  const { supabase, staff } = await requireStaff();
  const today = todayISO();
  const showSales = staff?.role === "admin" || staff?.role === "advisor";
  const weekFrom = addDays(today, -6);
  const monthFrom = today.slice(0, 8) + "01";
  const tomorrow = addDays(today, 1);
  const dueSince = addDays(today, -180);
  const dueUntil = addDays(today, 30);

  const [todayBookings, openJobs, openQuotes, dueVehicles, unpaidCount, sales] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, starts_at, ends_at, title, invoice_id, customer_id, vehicle_id, staff(full_name), customers(first_name, last_name, company_name), vehicles(rego, make, model)", { count: "exact" })
      .is("cancelled_at", null)
      .gte("starts_at", zoned(today, 0))
      .lt("starts_at", zoned(tomorrow, 0))
      .order("starts_at")
      .limit(15),
    supabase
      .from("invoices")
      .select("id, doc_type, job_card_number, job_status, description, created_at, customer_id, vehicle_id, customers(first_name, last_name, company_name), vehicles(rego, make, model)", { count: "exact" })
      .eq("doc_type", "invoice")
      .is("finalised_at", null)
      .eq("voided", false)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("doc_type", "quote")
      .is("finalised_at", null)
      .eq("voided", false),
    supabase
      .from("vehicles")
      .select("id, rego, make, model, next_service, customer_id, customers(first_name, last_name, company_name, mobile, phone)", { count: "exact" })
      .gte("next_service", dueSince)
      .lte("next_service", dueUntil)
      .order("next_service", { ascending: true })
      .limit(10),
    supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .not("finalised_at", "is", null)
      .eq("voided", false)
      .gt("balance_due", 0),
    // Sales (inc GST) since the earlier of 7 days ago and the 1st; same rules as /reports/sales.
    showSales
      ? supabase
          .from("invoices")
          .select("doc_type, post_date, total")
          .in("doc_type", ["invoice", "credit_note"])
          .not("finalised_at", "is", null)
          .eq("voided", false)
          .gte("post_date", weekFrom < monthFrom ? weekFrom : monthFrom)
          .lte("post_date", today)
          .limit(1000) // ponytail: ~150 invoices a month here; page it if a month ever passes 1,000
      : Promise.resolve({ data: [], error: null }),
  ]);

  for (const r of [todayBookings, openJobs, openQuotes, dueVehicles, unpaidCount, sales]) {
    if (r.error) throw r.error;
  }

  const bookingCount = todayBookings.count ?? todayBookings.data!.length;
  const openJobCount = openJobs.count ?? openJobs.data!.length;
  const dueCount = dueVehicles.count ?? dueVehicles.data!.length;
  const salesSince = (from: string) =>
    sales.data!.filter((r) => r.post_date! >= from)
      .reduce((t, r) => t + (r.doc_type === "credit_note" ? -1 : 1) * Math.round(Number(r.total) * 100), 0) / 100;
  const salesTiles = [
    ["Today's sales", today, salesSince(today)],
    ["Past 7 days", weekFrom, salesSince(weekFrom)],
    ["Month to date", monthFrom, salesSince(monthFrom)],
  ] as const;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-lg font-bold">Dashboard</h1>
          <p className="text-sm text-muted">{formatDay(today)}</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2 text-sm">
          <Link href="/bookings/new" className="rounded bg-accent px-3 py-1.5 font-bold text-white hover:bg-accent-dark">
            + New booking
          </Link>
          <Link href="/customers/new" className="rounded border border-line bg-panel px-3 py-1.5 hover:bg-btn">
            + New customer
          </Link>
          <Link href="/vehicles/new" className="rounded border border-line bg-panel px-3 py-1.5 hover:bg-btn">
            + New vehicle
          </Link>
        </div>
      </div>

      {showSales && (
        <div className="grid gap-3 sm:grid-cols-3">
          {salesTiles.map(([label, from, amount]) => (
            <Link key={label} href={`/reports/sales?from=${from}&to=${today}`} className="rounded border border-line border-t-2 border-t-accent bg-panel p-4 hover:bg-teal-50/40">
              <div className="text-xs font-bold tracking-wide text-muted uppercase">{label}</div>
              <div className="mt-1 text-2xl font-bold">{money(amount)}</div>
              <div className="mt-1 text-xs text-accent">Inc GST · open sales report →</div>
            </Link>
          ))}
        </div>
      )}

      {/* KPI summary tiles */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/diary" className="rounded border border-line border-t-2 border-t-accent bg-panel p-4 hover:bg-teal-50/40">
          <div className="text-xs font-bold tracking-wide text-muted uppercase">Today&apos;s bookings</div>
          <div className="mt-1 text-2xl font-bold">{bookingCount}</div>
          <div className="mt-1 text-xs text-accent">Open booking diary →</div>
        </Link>
        <Link href="/jobs?tab=jobs" className="rounded border border-line border-t-2 border-t-accent bg-panel p-4 hover:bg-teal-50/40">
          <div className="text-xs font-bold tracking-wide text-muted uppercase">Open jobs</div>
          <div className="mt-1 text-2xl font-bold">{openJobCount}</div>
          <div className="mt-1 text-xs text-accent">{openQuotes.count ?? 0} open quote{openQuotes.count === 1 ? "" : "s"} →</div>
        </Link>
        <Link href="/jobs?tab=invoices" className="rounded border border-line border-t-2 border-t-accent bg-panel p-4 hover:bg-teal-50/40">
          <div className="text-xs font-bold tracking-wide text-muted uppercase">Unpaid invoices</div>
          <div className="mt-1 text-2xl font-bold">{unpaidCount.count ?? 0}</div>
          <div className="mt-1 text-xs text-accent">View in Transaction Centre →</div>
        </Link>
        <Link href="/vehicles?due=1" className="rounded border border-line border-t-2 border-t-accent bg-panel p-4 hover:bg-teal-50/40">
          <div className="text-xs font-bold tracking-wide text-muted uppercase">Services due or overdue</div>
          <div className="mt-1 text-2xl font-bold">{dueCount}</div>
          <div className="mt-1 text-xs text-accent">View service-due list →</div>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <div className={head}>
            <h2>Today&apos;s bookings</h2>
            <Link href="/diary" className="text-sm font-normal text-accent hover:underline">Full diary</Link>
          </div>
          {todayBookings.data!.length === 0 ? (
            <p className="p-4 text-sm text-muted">No bookings for today.</p>
          ) : (
            <ul className="text-sm">
              {todayBookings.data!.map((b) => (
                <li key={b.id} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 hover:bg-canvas">
                  <span className="w-28 shrink-0 font-bold text-muted">{formatTime(b.starts_at)}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/bookings/${b.id}`} className="font-bold text-accent hover:underline">
                      {vehicleName(b.vehicles) || b.title || "Booking"}
                    </Link>
                    <div className="truncate text-muted">
                      {customerName(b.customers)}{b.title && b.vehicles ? ` · ${b.title}` : ""}
                    </div>
                  </div>
                  <span className="max-w-[35%] text-right text-xs text-muted">{b.staff?.full_name ?? "Unassigned"}</span>
                  {b.invoice_id && (
                    <Link href={`/jobs/${b.invoice_id}`} className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-xs text-white hover:bg-accent-dark">
                      Job
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={panel}>
          <div className={head}>
            <h2>Open job cards</h2>
            <Link href="/jobs?tab=jobs" className="text-sm font-normal text-accent hover:underline">Transaction Centre</Link>
          </div>
          {openJobs.data!.length === 0 ? (
            <p className="p-4 text-sm text-muted">No open job cards.</p>
          ) : (
            <ul className="text-sm">
              {openJobs.data!.map((j) => (
                <li key={j.id} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 hover:bg-canvas">
                  <Link href={`/jobs/${j.id}`} className="w-20 shrink-0 font-bold text-accent hover:underline">
                    {j.job_card_number ?? "Job card"}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{vehicleName(j.vehicles) || "Counter job"}</div>
                    <div className="truncate text-muted">{customerName(j.customers)}{j.description ? ` · ${j.description}` : ""}</div>
                  </div>
                  <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${STATUS_BADGE[j.job_status] ?? "bg-canvas"}`}>
                    {STATUS_LABEL[j.job_status] ?? j.job_status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${panel} lg:col-span-2`}>
          <div className={head}>
            <h2>Service due soon</h2>
            <Link href="/vehicles?due=1" className="text-sm font-normal text-accent hover:underline">View all</Link>
          </div>
          {dueVehicles.data!.length === 0 ? (
            <p className="p-4 text-sm text-muted">No vehicles due in the next 30 days.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th className="px-4 py-2">Rego</th>
                    <th className="px-4 py-2">Vehicle</th>
                    <th className="px-4 py-2">Owner</th>
                    <th className="px-4 py-2">Phone</th>
                    <th className="px-4 py-2">Due</th>
                    <th className="px-4 py-2 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {dueVehicles.data!.map((v) => {
                    const overdue = v.next_service !== null && v.next_service < today;
                    const phone = v.customers?.mobile || v.customers?.phone;
                    return (
                      <tr key={v.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                        <td className="whitespace-nowrap px-4 py-2 font-bold">
                          <Link href={`/vehicles/${v.id}`} className="text-accent hover:underline">{v.rego ?? "No rego"}</Link>
                        </td>
                        <td className="px-4 py-2">{[v.make, v.model].filter(Boolean).join(" ")}</td>
                        <td className="px-4 py-2">
                          {v.customer_id ? (
                            <Link href={`/customers/${v.customer_id}`} className="text-accent hover:underline">{customerName(v.customers)}</Link>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">{phone ?? "—"}</td>
                        <td className={`whitespace-nowrap px-4 py-2 ${overdue ? "font-bold text-red-700" : ""}`}>
                          {v.next_service ? v.next_service.split("-").reverse().join("/") : "—"}
                          {overdue && " (overdue)"}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <Link href={`/bookings/new?vehicle=${v.id}`} className="rounded border border-accent px-2 py-0.5 text-xs text-accent hover:bg-teal-50">
                            Book
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
