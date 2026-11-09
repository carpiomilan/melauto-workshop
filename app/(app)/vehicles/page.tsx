import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName } from "@/lib/format";
import { addDays, todayISO } from "@/lib/time";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const ddmmyyyy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

type Owner = { first_name: string | null; company_name: string | null; mobile: string | null; preferred_contact: string } | null;

/** "GWEN" or "gwen" → "Gwen" (WS stored many names in capitals). */
const niceName = (n: string) => (n === n.toUpperCase() || n === n.toLowerCase() ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : n);

/**
 * Opens the phone's Messages app with the reminder filled in (sms: link; nothing is sent by
 * the app, and no SMS service is involved). Mobiles only, and never for opted-out customers.
 */
function smsHref(owner: Owner, rego: string | null, due: string | null): string | null {
  if (!owner?.mobile || owner.preferred_contact === "none") return null;
  const number = owner.mobile.replace(/[^\d+]/g, "");
  if (number.length < 8) return null;
  const first = owner.first_name?.trim().split(/\s+/)[0];
  const name = first ? niceName(first) : owner.company_name?.trim() || "";
  const body = `Hi ${name}\nThis is Mel. I just want to remind you that you are due for a service for the car rego ${rego ?? ""}${due ? ` (due ${ddmmyyyy(due)})` : ""}. Hope to hear from you soon. Thanks`;
  return `sms:${number}?&body=${encodeURIComponent(body)}`; // "?&body=" works on iPhone and Android
}

export default async function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  const { supabase } = await requireStaff();
  const { due: rawDue, q: rawQ } = await searchParams;
  const dueOnly = rawDue === "1";
  const q = typeof rawQ === "string" ? rawQ.replace(/[^\p{L}\p{N}@.' \-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40) : "";
  const today = todayISO();
  const in30Days = addDays(today, 30);
  const since = addDays(today, -180); // older dates are stale imports from WS, and would crowd out the upcoming ones

  let query = supabase
    .from("vehicles")
    .select("id, rego, year, make, model, next_service, last_service, odometer, customers(id, first_name, last_name, company_name, mobile, phone, preferred_contact)")
    .limit(200);

  if (dueOnly) {
    query = query.gte("next_service", since).lte("next_service", in30Days).order("next_service", { ascending: true });
  } else {
    query = query.order("rego");
  }

  if (q) {
    const upper = q.toUpperCase().replace(/\s/g, "");
    query = query.or(`rego.ilike.%${upper}%,vin.ilike.%${upper}%,make.ilike.%${q}%,model.ilike.%${q}%`);
  }

  const { data: vehicles, error } = await query;
  if (error) throw error;

  const btn = "border border-line px-3 py-1";
  const dueHref = `/vehicles?${new URLSearchParams({ due: "1", ...(q ? { q } : {}) })}`;
  const allHref = `/vehicles${q ? `?${new URLSearchParams({ q })}` : ""}`;
  const clearHref = dueOnly ? "/vehicles?due=1" : "/vehicles";

  return (
    <section className={panel}>
      <div className={`${head} flex flex-wrap items-center gap-3`}>
        <h1 className="text-lg">{dueOnly ? "Service due" : "Vehicles"}</h1>
        <form className="flex min-w-0 items-center gap-1 text-sm font-normal">
          {dueOnly && <input type="hidden" name="due" value="1" />}
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Filter rego, VIN, make, model…"
            aria-label="Filter vehicles"
            className="w-56 min-w-0 rounded border border-line bg-panel px-2.5 py-1"
          />
          <button className="rounded border border-line bg-btn px-2.5 py-1 hover:bg-btn-active">Find</button>
          {q && (
            <Link href={clearHref} className="px-2 text-accent hover:underline">Clear</Link>
          )}
        </form>
        <div className="ml-auto flex text-sm font-normal" role="group" aria-label="Vehicle filter">
          <Link
            href={dueHref}
            aria-current={dueOnly ? "page" : undefined}
            className={`${btn} rounded-l ${dueOnly ? "bg-btn-active font-bold" : "bg-btn hover:bg-btn-active"}`}
          >
            Service due
          </Link>
          <Link
            href={allHref}
            aria-current={dueOnly ? undefined : "page"}
            className={`${btn} rounded-r border-l-0 ${dueOnly ? "bg-btn hover:bg-btn-active" : "bg-btn-active font-bold"}`}
          >
            All (first 200)
          </Link>
        </div>
        <Link href="/vehicles/new" className="rounded bg-accent px-3 py-1 text-sm font-normal text-white hover:bg-accent-dark">
          + New vehicle
        </Link>
      </div>
      {dueOnly && (
        <p className="border-b border-line bg-canvas px-4 py-2 text-sm text-muted">
          Next service date between {ddmmyyyy(since)} (up to 6 months overdue) and {ddmmyyyy(in30Days)}. Older dates are not shown. &ldquo;Remind by SMS&rdquo; opens your phone&apos;s Messages app with the reminder filled in; nothing is sent until you press send.
        </p>
      )}
      {vehicles.length === 0 ? (
        <p className="p-4 text-sm text-muted">
          {q ? "No matching vehicles." : dueOnly ? "No vehicles due for a service in the next 30 days." : "No vehicles yet."}
        </p>
      ) : (
        <>
        {dueOnly && (
          <ul className="divide-y divide-line text-sm md:hidden">
            {vehicles.map((v) => {
              const owner = v.customers;
              const overdue = v.next_service !== null && v.next_service < today;
              const sms = smsHref(owner, v.rego, v.next_service);
              const phone = owner?.mobile || owner?.phone;
              return (
                <li key={v.id} className="grid gap-2 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link href={`/vehicles/${v.id}`} className="font-bold text-accent">{v.rego ?? "No rego"}</Link>
                    <span className={overdue ? "font-bold text-red-700" : ""}>{v.next_service ? ddmmyyyy(v.next_service) : "—"}{overdue && " overdue"}</span>
                  </div>
                  <div className="text-muted">{[customerName(owner), [v.year, v.make, v.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</div>
                  <div className="flex flex-wrap gap-2">
                    {sms ? (
                      <a href={sms} className="rounded bg-accent px-3 py-2 font-bold text-white">Remind by SMS</a>
                    ) : (
                      <span className="rounded bg-canvas px-3 py-2 text-muted">{owner?.preferred_contact === "none" ? "Opted out" : "No mobile"}</span>
                    )}
                    {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="rounded border border-line px-3 py-2">Call</a>}
                    <Link href={`/bookings/new?vehicle=${v.id}`} className="rounded border border-accent px-3 py-2 text-accent">Book</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className={`overflow-x-auto ${dueOnly ? "hidden md:block" : ""}`}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2">Rego</th>
                <th className="px-4 py-2">Vehicle</th>
                <th className="px-4 py-2">Owner</th>
                <th className="px-4 py-2">Phone</th>
                <th className="px-4 py-2">Next service</th>
                <th className="px-4 py-2">Last service</th>
                <th className="px-4 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => {
                const overdue = v.next_service !== null && v.next_service < today;
                const owner = v.customers;
                const phone = owner?.mobile || owner?.phone;
                return (
                  <tr key={v.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                    <td className="whitespace-nowrap px-4 py-2">
                      <Link href={`/vehicles/${v.id}`} className="font-bold text-accent hover:underline">
                        {v.rego ?? "No rego"}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{[v.year, v.make, v.model].filter(Boolean).join(" ") || "—"}</td>
                    <td className="px-4 py-2">
                      {owner ? (
                        <Link href={`/customers/${owner.id}`} className="text-accent hover:underline">
                          {customerName(owner)}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                      {owner?.preferred_contact === "none" && (
                        <span className="ml-2 rounded bg-canvas px-1.5 py-0.5 text-xs text-muted">Opted out</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2">{phone || <span className="text-muted">—</span>}</td>
                    <td className={`whitespace-nowrap px-4 py-2 ${overdue ? "font-bold text-red-700" : ""}`}>
                      {v.next_service ? ddmmyyyy(v.next_service) : "—"}
                      {overdue && " (overdue)"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{ddmmyyyy(v.last_service) || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      {dueOnly && smsHref(owner, v.rego, v.next_service) && (
                        <a href={smsHref(owner, v.rego, v.next_service)!} className="mr-2 rounded bg-accent px-2.5 py-0.5 text-white hover:bg-accent-dark">
                          Remind by SMS
                        </a>
                      )}
                      <Link href={`/bookings/new?vehicle=${v.id}`} className="rounded border border-accent px-2.5 py-0.5 text-accent hover:bg-teal-50">
                        Book
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}
