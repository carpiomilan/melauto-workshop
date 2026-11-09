import Link from "next/link";
import { NewMenu } from "../../new-menu";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { customerName, money, UUID } from "@/lib/format";
import { STATUS_BADGE, STATUS_LABEL } from "../../jobs/statuses";
import { CustomerForm } from "../customer-form";
import { updateCustomer } from "../actions";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const ddmmyyyy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

export default async function CustomerPage({ params, searchParams }: PageProps<"/customers/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { added, saved } = await searchParams;

  const [c, vehicles, invoices] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    supabase.from("vehicles").select("id, rego, make, model, year, next_service").eq("customer_id", id).order("rego"),
    supabase
      .from("invoices")
      .select("id, doc_type, invoice_number, job_card_number, post_date, created_at, job_status, total, balance_due, finalised_at, voided, vehicles(rego)")
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  for (const r of [c, vehicles, invoices]) if (r.error) throw r.error;
  if (!c.data) notFound();
  const cust = c.data;
  const owing = invoices.data!.filter((i) => i.doc_type === "invoice" && i.finalised_at && !i.voided).reduce((s, i) => s + Math.round(Number(i.balance_due) * 100), 0) / 100;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/customers" className="text-accent hover:underline">← Customers</Link>
        <span className="text-muted">/</span>
        <span className="font-bold">{customerName(cust)}</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <section className={panel}>
            <div className={`${head} flex flex-wrap items-center gap-2`}>
              <span className="text-lg">{customerName(cust)}</span>
              {cust.cash_or_account === "account" && <span className="rounded bg-amber-100 px-2 text-sm font-normal">Account customer</span>}
              {owing > 0 && <span className="rounded bg-red-100 px-2 text-sm font-normal text-red-800">Owing {money(owing)}</span>}
              <div className="ml-auto"><NewMenu customerId={id} vehicles={vehicles.data!.map((v) => ({ id: v.id, rego: v.rego }))} /></div>
            </div>
            {added && <p role="status" className="mx-4 mt-3 rounded border border-teal-300 bg-teal-50 p-2 text-sm">Customer added. Add their vehicle below.</p>}
            <CustomerForm
              key={cust.updated_at}
              action={updateCustomer.bind(null, id)}
              updatedAt={cust.updated_at}
              saved={saved === "1"}
              submitLabel="Save changes"
              values={{
                customer_type: cust.customer_type, first_name: cust.first_name ?? "", last_name: cust.last_name ?? "",
                company_name: cust.company_name ?? "", mobile: cust.mobile ?? "", phone: cust.phone ?? "", email: cust.email ?? "",
                address1: cust.address1 ?? "", suburb: cust.suburb ?? "", state: cust.state ?? "", postcode: cust.postcode ?? "",
                preferred_contact: cust.preferred_contact, cash_or_account: cust.cash_or_account, abn: cust.abn ?? "", notes: cust.notes ?? "",
              }}
            />
          </section>

          <section className={panel}>
            <h2 className={head}>Invoices and jobs <span className="font-normal text-muted">(latest 30)</span></h2>
            {invoices.data!.length === 0 ? (
              <p className="p-4 text-sm text-muted">No invoices yet.</p>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                <tbody>
                  {invoices.data!.map((i) => (
                    <tr key={i.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                      <td className="px-4 py-2">
                        <Link href={`/jobs/${i.id}`} className="font-bold text-accent hover:underline">
                          {i.doc_type === "quote" ? "Quote" : i.doc_type === "credit_note" ? "Credit" : i.invoice_number ? `Invoice ${i.invoice_number}` : `Job card ${i.job_card_number ?? ""}`}
                        </Link>
                      </td>
                      <td className="px-4 py-2">{i.vehicles?.rego}</td>
                      <td className="px-4 py-2">
                        {i.finalised_at ? (
                          ddmmyyyy(i.post_date)
                        ) : (
                          <span className={`inline-block rounded px-2 py-0.5 text-xs ${STATUS_BADGE[i.job_status] ?? "bg-canvas"}`}>
                            {STATUS_LABEL[i.job_status]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right">{i.voided ? "Voided" : money(i.total)}</td>
                      <td className="px-4 py-2 text-right text-red-700">{i.finalised_at && !i.voided && Number(i.balance_due) > 0 ? (i.doc_type === "credit_note" ? `refund due ${money(i.balance_due)}` : `owes ${money(i.balance_due)}`) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <section className={panel}>
            <div className={`${head} flex items-center`}>
              Vehicles
              <Link href={`/vehicles/new?customer=${id}`} className="ml-auto rounded bg-accent px-2 py-0.5 text-sm font-normal text-white hover:bg-accent-dark">+ Add vehicle</Link>
            </div>
            {vehicles.data!.length === 0 ? (
              <p className="p-4 text-sm text-muted">No vehicles yet.</p>
            ) : (
              <ul className="text-sm">
                {vehicles.data!.map((v) => (
                  <li key={v.id} className="flex items-center gap-2 border-b border-line px-4 py-2 last:border-b-0">
                    <Link href={`/vehicles/${v.id}`} className="font-bold text-accent hover:underline">{v.rego ?? "No rego"}</Link>
                    <span className="flex-1 truncate">{[v.year, v.make, v.model].filter(Boolean).join(" ")}</span>
                    <NewMenu vehicleId={v.id} small />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
