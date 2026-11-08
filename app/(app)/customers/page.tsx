import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName } from "@/lib/format";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const { supabase } = await requireStaff();
  const { q: rawQ, type: rawType } = await searchParams;
  const q = typeof rawQ === "string" ? rawQ.replace(/[^\p{L}\p{N}@.' \-]/gu, " ").trim().slice(0, 60) : "";
  const type = rawType === "company" || rawType === "individual" || rawType === "account" ? rawType : "all";

  let query = supabase
    .from("customers")
    .select("id, customer_type, first_name, last_name, company_name, mobile, phone, email, suburb, cash_or_account")
    .eq("archived", false)
    .order("search_name")
    .limit(200);

  if (type === "account") query = query.eq("cash_or_account", "account");
  else if (type === "company" || type === "individual") query = query.eq("customer_type", type);

  if (q) {
    const lower = q.toLowerCase();
    const digits = q.replace(/\D/g, "");
    query = query.or([
      `search_name.ilike.%${lower}%`,
      `email.ilike.%${lower}%`,
      ...(digits.length >= 4 ? [`mobile_digits.like.%${digits}%`, `phone_digits.like.%${digits}%`] : []),
    ].join(","));
  }

  const { data: customers, error } = await query;
  if (error) throw error;

  const btn = "border border-line px-3 py-1";
  const tabHref = (t: string) => `/customers${t === "all" && !q ? "" : `?${new URLSearchParams({ ...(t !== "all" ? { type: t } : {}), ...(q ? { q } : {}) })}`}`;

  return (
    <section className={panel}>
      <div className={`${head} flex flex-wrap items-center gap-3`}>
        <h1 className="text-lg">Customers</h1>
        <form className="flex min-w-0 gap-1 text-sm font-normal">
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Filter name, phone, email…"
            aria-label="Filter customers"
            className="w-56 min-w-0 rounded border border-line bg-panel px-2.5 py-1"
          />
          <button className="rounded border border-line bg-btn px-2.5 py-1 hover:bg-btn-active">Find</button>
          {q && (
            <Link href={type === "all" ? "/customers" : `/customers?type=${type}`} className="self-center px-2 text-accent hover:underline">
              Clear
            </Link>
          )}
        </form>
        <div className="ml-auto flex text-sm font-normal" role="group" aria-label="Customer type">
          {[
            ["all", "All"],
            ["individual", "People"],
            ["company", "Companies"],
            ["account", "Account"],
          ].map(([key, label], i, arr) => (
            <Link
              key={key}
              href={tabHref(key)}
              aria-current={type === key ? "page" : undefined}
              className={`${btn} ${i > 0 ? "border-l-0" : "rounded-l"} ${i === arr.length - 1 ? "rounded-r" : ""} ${
                type === key ? "bg-btn-active font-bold" : "bg-btn hover:bg-btn-active"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
        <Link href="/customers/new" className="rounded bg-accent px-3 py-1 text-sm font-normal text-white hover:bg-accent-dark">
          + New customer
        </Link>
      </div>
      {customers.length === 0 ? (
        <p className="p-4 text-sm text-muted">No matching customers.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Mobile / Phone</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Suburb</th>
                <th className="px-4 py-2">Terms</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                  <td className="px-4 py-2">
                    <Link href={`/customers/${c.id}`} className="font-bold text-accent hover:underline">
                      {customerName(c)}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2">{c.mobile || c.phone || <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-2 text-muted">{c.email || "—"}</td>
                  <td className="px-4 py-2">{c.suburb || "—"}</td>
                  <td className="px-4 py-2">
                    {c.cash_or_account === "account" ? (
                      <span className="whitespace-nowrap rounded bg-amber-100 px-1.5 py-0.5 text-xs">Account</span>
                    ) : (
                      <span className="text-muted">Cash</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
