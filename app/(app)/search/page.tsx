import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, money, vehicleName } from "@/lib/format";
import { STATUS_LABEL } from "../jobs/statuses";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const ddmmyyyy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
// PostgREST filter strings break on commas/brackets; keep search text to safe characters.
const clean = (q: string) => q.replace(/[^\p{L}\p{N}@.' \-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const { supabase } = await requireStaff();
  const { q: raw } = await searchParams;
  const q = clean(typeof raw === "string" ? raw : "");
  if (!q) {
    return <p className={`${panel} p-6 text-muted`}>Type a rego, name, phone, VIN or invoice number in the search box above.</p>;
  }

  const lower = q.toLowerCase();
  const digits = q.replace(/\D/g, "");
  const rego = q.toUpperCase().replace(/\s/g, "");
  const isNumber = /^\d+$/.test(q);

  const [customers, vehicles, oldRegos, invoices] = await Promise.all([
    supabase
      .from("customers")
      .select("id, first_name, last_name, company_name, mobile, phone, email, suburb")
      .or([`search_name.ilike.%${lower}%`, `email.ilike.%${lower}%`,
           ...(digits.length >= 4 ? [`mobile_digits.like.%${digits}%`, `phone_digits.like.%${digits}%`] : [])].join(","))
      .order("search_name")
      .limit(25),
    supabase
      .from("vehicles")
      .select("id, rego, make, model, year, vin, customers(first_name, last_name, company_name)")
      .or(`rego.ilike.%${rego}%,vin.ilike.%${rego}%,make.ilike.%${q}%,model.ilike.%${q}%`)
      .order("rego")
      .limit(25),
    // A plate the car used to have still finds it.
    rego.length >= 2
      ? supabase.from("vehicle_rego_history").select("rego, vehicles(id, rego, make, model, year)").ilike("rego", `%${rego}%`).limit(10)
      : Promise.resolve({ data: [], error: null }),
    isNumber
      ? supabase
          .from("invoices")
          .select("id, doc_type, invoice_number, job_card_number, post_date, job_status, total, finalised_at, customers(first_name, last_name, company_name), vehicles(rego, make, model)")
          .or(`invoice_number.eq.${q},job_card_number.eq.${q}`)
          .limit(10)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [customers, vehicles, oldRegos, invoices]) if (r.error) throw r.error;

  const total = customers.data!.length + vehicles.data!.length + oldRegos.data!.length + invoices.data!.length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold">Results for “{q}”</h1>
        <span className="text-sm text-muted">{total === 0 ? "Nothing found." : ""}</span>
        <Link href={`/customers/new?name=${encodeURIComponent(q)}`} className="ml-auto rounded bg-accent px-3 py-1 text-white hover:bg-accent-dark">
          + New customer
        </Link>
      </div>

      {invoices.data!.length > 0 && (
        <section className={panel}>
          <h2 className={head}>Invoices and job cards</h2>
          <ul>
            {invoices.data!.map((i) => (
              <li key={i.id} className="border-b border-line last:border-b-0">
                <Link href={`/jobs/${i.id}`} className="flex flex-wrap gap-x-4 px-4 py-2 hover:bg-canvas">
                  <span className="font-bold text-accent">
                    {i.invoice_number ? `Invoice ${i.invoice_number}` : `Job card ${i.job_card_number ?? ""}`}
                  </span>
                  <span>{customerName(i.customers)}</span>
                  <span className="text-muted">{vehicleName(i.vehicles)}</span>
                  <span className="ml-auto text-sm">
                    {i.finalised_at ? `${ddmmyyyy(i.post_date)} · ${money(i.total)}` : STATUS_LABEL[i.job_status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(vehicles.data!.length > 0 || oldRegos.data!.length > 0) && (
        <section className={panel}>
          <h2 className={head}>Vehicles</h2>
          <ul>
            {vehicles.data!.map((v) => (
              <li key={v.id} className="border-b border-line last:border-b-0">
                <Link href={`/vehicles/${v.id}`} className="flex flex-wrap gap-x-4 px-4 py-2 hover:bg-canvas">
                  <span className="min-w-24 whitespace-nowrap font-bold text-accent">{v.rego ?? "No rego"}</span>
                  <span>{[v.year, v.make, v.model].filter(Boolean).join(" ")}</span>
                  <span className="text-muted">{customerName(v.customers)}</span>
                </Link>
              </li>
            ))}
            {oldRegos.data!.filter((h) => h.vehicles).map((h) => (
              <li key={`old-${h.rego}-${h.vehicles!.id}`} className="border-b border-line last:border-b-0">
                <Link href={`/vehicles/${h.vehicles!.id}`} className="flex flex-wrap gap-x-4 px-4 py-2 hover:bg-canvas">
                  <span className="min-w-24 whitespace-nowrap font-bold text-accent">{h.vehicles!.rego ?? "No rego"}</span>
                  <span>{[h.vehicles!.year, h.vehicles!.make, h.vehicles!.model].filter(Boolean).join(" ")}</span>
                  <span className="text-sm text-muted">used to be {h.rego}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {customers.data!.length > 0 && (
        <section className={panel}>
          <h2 className={head}>Customers</h2>
          <ul>
            {customers.data!.map((c) => (
              <li key={c.id} className="border-b border-line last:border-b-0">
                <Link href={`/customers/${c.id}`} className="flex flex-wrap gap-x-4 px-4 py-2 hover:bg-canvas">
                  <span className="font-bold text-accent">{customerName(c)}</span>
                  <span>{c.mobile || c.phone}</span>
                  <span className="text-muted">{c.email}</span>
                  <span className="ml-auto text-sm text-muted">{c.suburb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
