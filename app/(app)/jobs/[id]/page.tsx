import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { customerName, money, UUID } from "@/lib/format";
import { todayISO } from "@/lib/time";
import { addLine, deleteLine, deletePayment, finaliseJob, recordPayment, updateJob } from "../actions";
import { PAYMENT_METHODS, STATUS_BADGE, STATUS_LABEL } from "../statuses";
import { FinaliseForm, PaymentForm } from "./invoice-forms";
import { JobLines } from "./job-lines";
import { JobDetailsForm } from "./job-details-form";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const ddmmyyyy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");


export default async function JobPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, staff } = await requireStaff();
  const { saved } = await searchParams;
  const canTakeMoney = staff?.role === "admin" || staff?.role === "advisor";

  const { data: job, error } = await supabase
    .from("invoices")
    .select("*, customers(*), vehicles(*), invoice_lines(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!job) notFound();

  const history = job.vehicle_id
    ? await supabase
        .from("invoices")
        .select("id, invoice_number, post_date, odometer, description, total")
        .eq("vehicle_id", job.vehicle_id)
        .not("finalised_at", "is", null)
        .neq("id", id)
        .order("post_date", { ascending: false })
        .limit(10)
    : { data: [], error: null };
  if (history.error) throw history.error;

  const locked = job.finalised_at !== null;
  const isInvoice = job.doc_type === "invoice";
  const payments = locked && isInvoice
    ? await supabase.from("payments").select("id, paid_on, amount, method, reference").eq("invoice_id", id).order("paid_on").order("created_at")
    : { data: [], error: null };
  if (payments.error) throw payments.error;
  const lines = [...job.invoice_lines].sort((a, b) => a.line_no - b.line_no);
  const lineTotalCents = lines.reduce((s, l) => s + Math.round(Number(l.line_amount) * 100), 0);
  const c = job.customers;
  const v = job.vehicles;

  // Totals: JobLines shows the stored totals when finalised, otherwise an estimate.
  const inc = job.price_includes_tax ? "inc GST" : "ex GST";
  const backTab = locked ? "/jobs?tab=invoices" : job.doc_type === "quote" ? "/jobs?tab=quotes" : "/jobs";
  const docTitle = job.doc_type === "quote"
    ? "Quote"
    : job.doc_type === "credit_note"
      ? `Credit ${job.invoice_number ?? ""}`
      : job.invoice_number
        ? `Invoice ${job.invoice_number}`
        : "Job card";

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={backTab} className="text-accent hover:underline">← Transaction Centre</Link>
        <span className="text-muted">/</span>
        <span className="font-bold">{docTitle}{job.job_card_number ? ` · ${job.job_card_number}` : ""}</span>
        <span className={`rounded px-2 py-0.5 text-xs ${STATUS_BADGE[job.job_status] ?? "bg-canvas"}`}>
          {STATUS_LABEL[job.job_status] ?? job.job_status}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-4">
          <section className={panel}>
            <div className={`${head} flex flex-wrap items-center gap-2`}>
              <span className="text-lg">
                {docTitle}
                {job.job_card_number && <span className="ml-2 font-normal text-muted">{job.job_card_number}</span>}
              </span>
              {locked && <span className="rounded bg-ink px-2 text-sm font-normal text-white">Finalised {ddmmyyyy(job.post_date)}</span>}
              {job.voided && <span className="rounded bg-red-700 px-2 text-sm font-normal text-white">Voided</span>}
              {locked && (
                <a href={`/invoices/${id}/print`} target="_blank" className="ml-auto rounded bg-accent px-4 py-1.5 text-sm font-bold text-white hover:bg-accent-dark">
                  🖨 Print invoice
                </a>
              )}
            </div>
            {locked ? (
              <dl className="grid gap-2 p-4 sm:grid-cols-2">
                <div><dt className="text-sm text-muted">Status</dt><dd>{STATUS_LABEL[job.job_status]}</dd></div>
                <div><dt className="text-sm text-muted">Odometer</dt><dd>{job.odometer?.toLocaleString("en-AU") ?? "—"} km</dd></div>
                <div className="sm:col-span-2"><dt className="text-sm text-muted">Work</dt><dd>{job.description}</dd></div>
                {job.job_card_notes && <div className="sm:col-span-2"><dt className="text-sm text-muted">Notes</dt><dd className="whitespace-pre-wrap">{job.job_card_notes}</dd></div>}
              </dl>
            ) : (
              <JobDetailsForm
                key={job.updated_at}
                action={updateJob.bind(null, id)}
                updatedAt={job.updated_at}
                saved={saved === "1"}
                defaults={{
                  job_status: job.job_status,
                  odometer: job.odometer?.toString() ?? "",
                  description: job.description ?? "",
                  job_card_notes: job.job_card_notes ?? "",
                }}
              />
            )}
          </section>

          <section className={panel}>
            <h2 className={head}>Labour and parts</h2>
            <JobLines
              lines={lines.map((l) => ({
                id: l.id, item_code: l.item_code, line_type: l.line_type, description: l.description,
                quantity: Number(l.quantity), unit_price: Number(l.unit_price), line_amount: Number(l.line_amount),
                line_subtotal: l.line_subtotal === null ? null : Number(l.line_subtotal),
                line_gst: l.line_gst === null ? null : Number(l.line_gst),
              }))}
              locked={locked}
              inc={inc}
              stored={locked ? { subtotal: Number(job.subtotal), gst: Number(job.gst), total: Number(job.total) } : null}
              addAction={addLine.bind(null, id)}
              removeAction={deleteLine.bind(null, id)}
            />
            {!locked && isInvoice && !job.voided && (
              <div className="border-t border-line">
                {canTakeMoney ? (
                  <FinaliseForm action={finaliseJob.bind(null, id)} totalCents={lineTotalCents} totalLabel={money(lineTotalCents / 100)} />
                ) : (
                  <p className="p-4 text-sm text-muted">An advisor or admin finalises the invoice when the job is done.</p>
                )}
              </div>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          {locked && isInvoice && (
            <section className={panel}>
              <h2 className={head}>Payments</h2>
              <dl className="grid grid-cols-2 gap-1 px-4 pt-3 text-sm">
                <dt className="text-muted">Total</dt><dd className="text-right">{money(job.total)}</dd>
                <dt className="text-muted">Paid</dt><dd className="text-right">{money(Number(job.total) - Number(job.balance_due))}</dd>
                <dt className="font-bold">Balance due</dt>
                <dd className={`text-right font-bold ${Number(job.balance_due) > 0 ? "text-red-700" : "text-emerald-700"}`}>{money(job.balance_due)}</dd>
              </dl>
              {payments.data.length > 0 && (
                <ul className="mt-2 border-t border-line text-sm">
                  {payments.data.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 border-b border-line px-4 py-1.5 last:border-b-0">
                      <span>{ddmmyyyy(p.paid_on)}</span>
                      <span className="text-muted">{PAYMENT_METHODS.find(([m]) => m === p.method)?.[1] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}</span>
                      <span className="ml-auto">{money(p.amount)}</span>
                      {staff?.role === "admin" && (
                        <form action={deletePayment.bind(null, id, p.id)}>
                          <button className="text-xs text-muted hover:text-red-700" aria-label="Remove payment" title="Remove (entered by mistake)">✕</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {Number(job.total) > Number(job.balance_due) && payments.data.length === 0 && (
                <p className="px-4 pt-2 text-xs text-muted">Paid in Workshop Software before the move.</p>
              )}
              {canTakeMoney && !job.voided && <PaymentForm action={recordPayment.bind(null, id)} balance={Number(job.balance_due).toFixed(2)} today={todayISO()} />}
            </section>
          )}
          <section className={panel}>
            <h2 className={head}>Customer</h2>
            <div className="p-4 text-sm">
              {c ? (
                <>
                  <Link href={`/customers/${c.id}`} className="font-bold text-accent hover:underline">{customerName(c)}</Link>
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
                  <Link href={`/vehicles/${v.id}`} className="text-lg font-bold text-accent hover:underline">{v.rego ?? "No rego"}</Link>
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
    </div>
  );
}
