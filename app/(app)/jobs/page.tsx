import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { customerName, vehicleName } from "@/lib/format";
import { dateOf } from "@/lib/time";
import { STATUS_LABEL } from "./statuses";

// Per-user, uncached page: render per request (the layout's opt-out doesn't carry down).
export const instant = false;

export default async function JobsPage() {
  const { supabase } = await requireStaff();
  const { data: jobs, error } = await supabase
    .from("invoices")
    .select("id, doc_type, job_card_number, job_status, description, created_at, customers(first_name, last_name, company_name), vehicles(rego, make, model)")
    .is("finalised_at", null)
    .eq("voided", false)
    .order("created_at", { ascending: false });
  if (error) throw error;

  return (
    <section className="overflow-hidden rounded border border-line bg-panel">
      <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">Open jobs</h1>
      {jobs.length === 0 ? (
        <p className="p-4 text-muted">No open jobs. Open a job card from a booking in the diary.</p>
      ) : (
        <table className="w-full text-left">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th className="px-4 py-2">Job</th>
              <th className="px-4 py-2">Vehicle</th>
              <th className="px-4 py-2">Customer</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Opened</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className="border-b border-line last:border-b-0 hover:bg-canvas">
                <td className="px-4 py-2">
                  <Link href={`/jobs/${j.id}`} className="font-bold text-accent hover:underline">
                    {j.job_card_number ?? "Job card"}
                  </Link>
                  {j.doc_type === "quote" && <span className="ml-2 rounded bg-amber-100 px-1 text-xs">Quote</span>}
                  <div className="text-sm text-muted">{j.description}</div>
                </td>
                <td className="px-4 py-2">{vehicleName(j.vehicles)}</td>
                <td className="px-4 py-2">{customerName(j.customers)}</td>
                <td className="px-4 py-2">{STATUS_LABEL[j.job_status] ?? j.job_status}</td>
                <td className="px-4 py-2 text-sm">{dateOf(j.created_at).split("-").reverse().join("/")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
