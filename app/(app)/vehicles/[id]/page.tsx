import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { customerName, money, UUID } from "@/lib/format";
import { todayISO } from "@/lib/time";
import { STATUS_BADGE, STATUS_LABEL } from "../../jobs/statuses";
import { ChangeOwnerForm, VehicleForm } from "../vehicle-form";
import { changeOwner, updateVehicle } from "../actions";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const ddmmyyyy = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");

export default async function VehiclePage({ params, searchParams }: PageProps<"/vehicles/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { saved } = await searchParams;

  const [v, history, regos] = await Promise.all([
    supabase.from("vehicles").select("*, customers(id, first_name, last_name, company_name, mobile, phone, email)").eq("id", id).maybeSingle(),
    supabase
      .from("invoices")
      .select("id, doc_type, invoice_number, job_card_number, post_date, created_at, odometer, description, job_status, total, finalised_at, voided, customers(first_name, last_name, company_name)")
      .eq("vehicle_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("vehicle_rego_history").select("rego, rego_state, replaced_at").eq("vehicle_id", id).order("replaced_at", { ascending: false }),
  ]);
  for (const r of [v, history, regos]) if (r.error) throw r.error;
  if (!v.data) notFound();
  const car = v.data;
  const owner = car.customers;
  const due = car.next_service && car.next_service < todayISO();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/vehicles" className="text-accent hover:underline">← Vehicles</Link>
        <span className="text-muted">/</span>
        <span className="font-bold">{car.rego ?? "No rego"}</span>
        {[car.year, car.make, car.model].filter(Boolean).length > 0 && (
          <span className="text-muted">· {[car.year, car.make, car.model].filter(Boolean).join(" ")}</span>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <section className={panel}>
            <div className={`${head} flex flex-wrap items-center gap-3`}>
              <span className="text-lg">{car.rego ?? "No rego"}</span>
              <span className="font-normal">{[car.year, car.make, car.model].filter(Boolean).join(" ")}</span>
              <Link href={`/bookings/new?vehicle=${id}`} className="ml-auto rounded bg-accent px-3 py-1 text-sm font-normal text-white hover:bg-accent-dark">+ New booking</Link>
            </div>
            <VehicleForm
              key={car.updated_at}
              action={updateVehicle.bind(null, id)}
              updatedAt={car.updated_at}
              saved={saved === "1"}
              submitLabel="Save changes"
              values={{
                rego: car.rego ?? "", rego_state: car.rego_state ?? "", vin: car.vin ?? "", make: car.make ?? "", model: car.model ?? "",
                year: car.year?.toString() ?? "", colour: car.colour ?? "", odometer: car.odometer?.toString() ?? "",
                next_service: car.next_service ?? "", next_service_km: car.next_service_km?.toString() ?? "", notes: car.notes ?? "",
              }}
            />
          </section>

          <section className={panel}>
            <h2 className={head}>Service history <span className="font-normal text-muted">(all owners, latest 50)</span></h2>
            {history.data!.length === 0 ? (
              <p className="p-4 text-sm text-muted">No jobs yet.</p>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                <tbody>
                  {history.data!.map((i) => (
                    <tr key={i.id} className="border-b border-line align-top last:border-b-0 hover:bg-canvas">
                      <td className="whitespace-nowrap px-4 py-2">
                        <Link href={`/jobs/${i.id}`} className="font-bold text-accent hover:underline">
                          {i.finalised_at ? ddmmyyyy(i.post_date) : (
                            <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-normal ${STATUS_BADGE[i.job_status] ?? "bg-canvas"}`}>
                              {STATUS_LABEL[i.job_status]}
                            </span>
                          )}
                        </Link>
                        <div className="text-muted">{i.invoice_number ? `Invoice ${i.invoice_number}` : i.doc_type === "quote" ? "Quote" : "Job card"}</div>
                      </td>
                      <td className="px-4 py-2">
                        {i.description}
                        <div className="text-muted">{customerName(i.customers)}{i.odometer ? ` · ${i.odometer.toLocaleString("en-AU")} km` : ""}</div>
                      </td>
                      <td className="px-4 py-2 text-right">{i.voided ? "Voided" : money(i.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <section className={panel}>
            <h2 className={head}>Owner</h2>
            {owner ? (
              <div className="px-4 pt-3 text-sm">
                <Link href={`/customers/${owner.id}`} className="font-bold text-accent hover:underline">{customerName(owner)}</Link>
                {owner.mobile && <p>Mobile: {owner.mobile}</p>}
                {owner.phone && <p>Phone: {owner.phone}</p>}
                {owner.email && <p>{owner.email}</p>}
              </div>
            ) : <p className="px-4 pt-3 text-sm text-muted">No owner on file.</p>}
            <ChangeOwnerForm action={changeOwner.bind(null, id)} />
          </section>
          <section className={panel}>
            <h2 className={head}>Service</h2>
            <dl className="grid grid-cols-2 gap-2 p-4 text-sm">
              <dt className="text-muted">Next service</dt>
              <dd className={due ? "font-bold text-red-700" : ""}>{car.next_service ? ddmmyyyy(car.next_service) : "—"}{due ? " (overdue)" : ""}</dd>
              <dt className="text-muted">Or at</dt><dd>{car.next_service_km ? `${car.next_service_km.toLocaleString("en-AU")} km` : "—"}</dd>
              <dt className="text-muted">Last service</dt><dd>{ddmmyyyy(car.last_service) || "—"}</dd>
              <dt className="text-muted">Odometer</dt><dd>{car.odometer ? `${car.odometer.toLocaleString("en-AU")} km` : "—"}</dd>
            </dl>
          </section>
          {regos.data!.length > 0 && (
            <section className={panel}>
              <h2 className={head}>Previous regos</h2>
              <ul className="text-sm">
                {regos.data!.map((r) => (
                  <li key={`${r.rego}-${r.replaced_at}`} className="flex border-b border-line px-4 py-2 last:border-b-0">
                    <span className="font-bold">{r.rego}</span>
                    <span className="ml-auto text-muted">until {ddmmyyyy(r.replaced_at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
