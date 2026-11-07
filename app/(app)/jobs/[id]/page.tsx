import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { customerName, money, UUID } from "@/lib/format";
import { SubmitButton } from "../../../submit-button";
import { addLine, deleteLine, updateJob } from "../actions";
import { JOB_STATUSES, LINE_TYPES, STATUS_LABEL } from "../statuses";

const field = "w-full rounded border border-line px-2 py-1.5";
const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const ddmmyyyy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

// Per-user, uncached page: render per request (the layout's opt-out doesn't carry down).
export const instant = false;

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireStaff();

  const { data: job, error } = await supabase
    .from("invoices")
    .select("*, customers(*), vehicles(*), invoice_lines(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!job) notFound();

  const [products, history] = await Promise.all([
    supabase.from("products").select("id, item_code, description, retail_price").eq("active", true).order("item_code"),
    job.vehicle_id
      ? supabase
          .from("invoices")
          .select("id, invoice_number, post_date, odometer, description, total")
          .eq("vehicle_id", job.vehicle_id)
          .not("finalised_at", "is", null)
          .neq("id", id)
          .order("post_date", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (products.error) throw products.error;
  if (history.error) throw history.error;

  const locked = job.finalised_at !== null;
  const lines = [...job.invoice_lines].sort((a, b) => a.line_no - b.line_no);
  const c = job.customers;
  const v = job.vehicles;

  // Finalised: show the stored totals. Open: an estimate from the stored line subtotal/GST
  // (B4b does the real maths). Sums in cents to avoid float drift.
  const cents = (n: number | string | null) => Math.round(Number(n ?? 0) * 100);
  const sumCents = (pick: (l: (typeof lines)[number]) => number | string | null) => lines.reduce((s, l) => s + cents(pick(l)), 0) / 100;
  const subtotal = locked ? Number(job.subtotal) : sumCents((l) => l.line_subtotal ?? l.line_amount);
  const gst = locked ? Number(job.gst) : sumCents((l) => l.line_gst);
  const total = locked ? Number(job.total) : sumCents((l) => l.line_amount);
  const inc = job.price_includes_tax ? "inc GST" : "ex GST";

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="grid content-start gap-4">
        <section className={panel}>
          <div className={`${head} flex flex-wrap items-center gap-2`}>
            <span className="text-lg">
              {job.doc_type === "quote" ? "Quote" : job.invoice_number ? `Invoice ${job.invoice_number}` : "Job card"}
              {job.job_card_number && <span className="ml-2 font-normal text-muted">{job.job_card_number}</span>}
            </span>
            {locked && <span className="rounded bg-ink px-2 text-sm font-normal text-white">Finalised {ddmmyyyy(job.post_date)}</span>}
            {job.voided && <span className="rounded bg-red-700 px-2 text-sm font-normal text-white">Voided</span>}
          </div>
          {locked ? (
            <dl className="grid gap-2 p-4 sm:grid-cols-2">
              <div><dt className="text-sm text-muted">Status</dt><dd>{STATUS_LABEL[job.job_status]}</dd></div>
              <div><dt className="text-sm text-muted">Odometer</dt><dd>{job.odometer?.toLocaleString("en-AU") ?? "—"} km</dd></div>
              <div className="sm:col-span-2"><dt className="text-sm text-muted">Work</dt><dd>{job.description}</dd></div>
              {job.job_card_notes && <div className="sm:col-span-2"><dt className="text-sm text-muted">Notes</dt><dd className="whitespace-pre-wrap">{job.job_card_notes}</dd></div>}
            </dl>
          ) : (
            <form action={updateJob.bind(null, id)} className="grid gap-3 p-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                Status
                <select name="job_status" defaultValue={job.job_status} className={field}>
                  {JOB_STATUSES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                Odometer (km)
                <input name="odometer" inputMode="numeric" defaultValue={job.odometer ?? ""} className={field} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                Work requested
                <input name="description" defaultValue={job.description ?? ""} className={field} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                Job card notes (for the mechanic)
                <textarea name="job_card_notes" rows={3} defaultValue={job.job_card_notes ?? ""} className={field} />
              </label>
              <div className="sm:col-span-2">
                <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Save</SubmitButton>
              </div>
            </form>
          )}
        </section>

        <section className={panel}>
          <h2 className={head}>Labour and parts</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Unit ({inc})</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  {!locked && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-3 text-muted">No lines yet.</td></tr>
                )}
                {lines.map((l) => (
                  <tr key={l.id} className="border-b border-line">
                    <td className="px-3 py-2">
                      {l.item_code ?? "—"}
                      {l.line_type && <span className="ml-1 text-xs capitalize text-muted">{l.line_type}</span>}
                    </td>
                    <td className="px-3 py-2">{l.description}</td>
                    <td className="px-3 py-2 text-right">{Number(l.quantity)}</td>
                    <td className="px-3 py-2 text-right">{money(l.unit_price)}</td>
                    <td className="px-3 py-2 text-right">{money(l.line_amount)}</td>
                    {!locked && (
                      <td className="px-3 py-2 text-right">
                        <form action={deleteLine.bind(null, id, l.id)}>
                          <SubmitButton pendingText="…" className="text-red-700 hover:underline">Remove</SubmitButton>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="text-right">
                <tr><td colSpan={4} className="px-3 pt-2 text-muted">Subtotal</td><td className="px-3 pt-2">{money(subtotal)}</td></tr>
                <tr><td colSpan={4} className="px-3 text-muted">GST</td><td className="px-3">{money(gst)}</td></tr>
                <tr className="font-bold"><td colSpan={4} className="px-3 pb-2">Total{!locked && " (estimate)"}</td><td className="px-3 pb-2">{money(total)}</td></tr>
              </tfoot>
            </table>
          </div>
          {!locked && (
            <form action={addLine.bind(null, id)} className="grid gap-2 border-t border-line bg-canvas p-3 sm:grid-cols-[1.4fr_7rem_1.6fr_5rem_7rem_auto] sm:items-end">
              <label className="flex flex-col gap-1 text-sm">
                Product
                <select name="product_id" className={field}>
                  <option value="">(Custom line)</option>
                  {products.data.map((p) => (
                    <option key={p.id} value={p.id}>{p.item_code} — {p.description}{p.retail_price !== null ? ` (${money(p.retail_price)})` : ""}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Type
                <select name="line_type" defaultValue="labour" className={field} title="Used for custom lines; products keep their own type">
                  {LINE_TYPES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Description
                <input name="description" placeholder="Uses the product's if blank" className={field} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Qty
                <input name="quantity" required defaultValue="1" inputMode="decimal" className={field} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Unit {inc}
                <input name="unit_price" inputMode="decimal" placeholder="Product price" className={field} />
              </label>
              <SubmitButton pendingText="Adding…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Add</SubmitButton>
            </form>
          )}
        </section>
      </div>

      <aside className="grid content-start gap-4">
        <section className={panel}>
          <h2 className={head}>Customer</h2>
          <div className="p-4 text-sm">
            {c ? (
              <>
                <p className="font-bold">{customerName(c)}</p>
                {c.mobile && <p>Mobile: {c.mobile}</p>}
                {c.phone && <p>Phone: {c.phone}</p>}
                {c.email && <p>{c.email}</p>}
                {c.cash_or_account === "account" && <p className="mt-1 text-amber-700">Account customer</p>}
                {c.notes && <p className="mt-2 text-muted">{c.notes}</p>}
              </>
            ) : <p className="text-muted">No customer</p>}
          </div>
        </section>
        <section className={panel}>
          <h2 className={head}>Vehicle</h2>
          <div className="p-4 text-sm">
            {v ? (
              <>
                <p className="text-lg font-bold">{v.rego}</p>
                <p>{[v.year, v.make, v.model].filter(Boolean).join(" ")}</p>
                {v.vin && <p className="text-muted">VIN {v.vin}</p>}
                {v.next_service && <p className="mt-1">Next service due {ddmmyyyy(v.next_service)}</p>}
              </>
            ) : <p className="text-muted">No vehicle</p>}
          </div>
        </section>
        <section className={panel}>
          <h2 className={head}>Last visits</h2>
          {history.data.length === 0 ? (
            <p className="p-4 text-sm text-muted">No previous invoices for this vehicle.</p>
          ) : (
            <ul className="text-sm">
              {history.data.map((h) => (
                <li key={h.id} className="border-b border-line px-4 py-2 last:border-b-0">
                  <Link href={`/jobs/${h.id}`} className="text-accent hover:underline">
                    {ddmmyyyy(h.post_date)} · {h.invoice_number}
                  </Link>
                  <span className="float-right">{money(h.total)}</span>
                  <div className="text-muted">{h.description}{h.odometer ? ` · ${h.odometer.toLocaleString("en-AU")} km` : ""}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
