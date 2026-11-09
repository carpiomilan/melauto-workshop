import Link from "next/link";
import { xeroConfigured } from "@/lib/xero";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { devModeUntil } from "@/lib/dev-mode";
import { customerName, money, UUID } from "@/lib/format";
import { todayISO } from "@/lib/time";
import { addLine, convertQuote, convertToQuote, copyToNewJob, deleteTestDocument, emailDocument, setNextService, createCreditNote, deleteLine, updateLine, deletePayment, finaliseJob, recordPayment, updateJob, voidInvoice } from "../actions";
import { PAYMENT_METHODS, STATUS_BADGE, STATUS_LABEL } from "../statuses";
import { DeleteTestForm, EmailForm, FinaliseForm, PaymentForm, VoidForm } from "./invoice-forms";
import { JobLines } from "./job-lines";
import { JobDetailsForm } from "./job-details-form";
import { NextServiceForm } from "./next-service-form";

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
  const isCredit = job.doc_type === "credit_note";
  const [payments, credits, parent, cutover] = await Promise.all([
    isInvoice || (isCredit && locked)
      ? supabase.from("payments").select("id, paid_on, amount, method, reference").eq("invoice_id", id).order("paid_on").order("created_at")
      : { data: [], error: null },
    isInvoice && locked
      ? supabase.from("invoices").select("id, invoice_number, job_card_number, total, credit_applied, finalised_at").eq("credit_note_for_id", id).order("created_at")
      : { data: [], error: null },
    isCredit && job.credit_note_for_id
      ? supabase.from("invoices").select("id, invoice_number").eq("id", job.credit_note_for_id).maybeSingle()
      : { data: null, error: null },
    staff?.role === "admin"
      ? supabase.from("xero_settings").select("value").eq("key", "cutover_date").maybeSingle()
      : { data: { value: "n/a" }, error: null },
  ]);
  for (const r of [payments, credits, parent, cutover]) if (r.error) throw r.error;
  // Admins in developer mode, before go-live, on documents made in this app and not in Xero (the DB re-checks all of it).
  const canDeleteTest = staff?.role === "admin" && !cutover.data && !job.imported_id && !job.xero_invoice_id && (await devModeUntil()) !== null;
  const docName = job.doc_type === "quote" ? "quote" : isCredit ? "credit note" : locked ? "invoice" : "job card";
  // Money: an invoice's paid part excludes what credit notes took off it; a credit note's
  // refunded part excludes what it took off its invoice.
  const credited = credits.data!.filter((cn) => cn.finalised_at).reduce((s, cn) => s + Number(cn.credit_applied), 0);
  const settled = Number(job.total) - Number(job.balance_due) - (isCredit ? Number(job.credit_applied) : credited);
  const deposits = !locked ? payments.data!.reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0) / 100 : 0;
  const voidable = locked && isInvoice && !job.voided && !job.imported_id && !job.xero_invoice_id
    && Number(job.balance_due) === Number(job.total) && payments.data!.length === 0 && !credits.data!.some((cn) => cn.finalised_at);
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
      ? (job.invoice_number ? `Credit note ${job.invoice_number}` : "Credit note (draft)")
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

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-4">
          <section className={panel}>
            <div className={`${head} flex flex-wrap items-center gap-2`}>
              <span className="text-lg">
                {docTitle}
                {job.job_card_number && <span className="ml-2 font-normal text-muted">{job.job_card_number}</span>}
              </span>
              {locked && <span className="rounded bg-ink px-2 text-sm font-normal text-white">Finalised {ddmmyyyy(job.post_date)}</span>}
              {job.voided && <span className="rounded bg-red-700 px-2 text-sm font-normal text-white">Voided</span>}
              {isCredit && parent.data && (
                <Link href={`/jobs/${parent.data.id}`} className="text-sm font-normal text-accent hover:underline">for invoice {parent.data.invoice_number}</Link>
              )}
              {(locked || (!job.voided && !isCredit)) && (
                <a href={`/invoices/${id}/print`} target="_blank" className="ml-auto rounded bg-accent px-4 py-1.5 text-sm font-bold text-white hover:bg-accent-dark">
                  🖨 Print {locked ? (isCredit ? "credit note" : "invoice") : job.doc_type === "quote" ? "quote" : "estimate"}
                </a>
              )}
            </div>
            {locked || job.voided ? (
              <dl className="grid gap-2 p-4 sm:grid-cols-2">
                <div><dt className="text-sm text-muted">Status</dt><dd>{STATUS_LABEL[job.job_status]}</dd></div>
                <div><dt className="text-sm text-muted">Odometer</dt><dd>{job.odometer?.toLocaleString("en-AU") ?? "—"} km</dd></div>
                <div className="sm:col-span-2"><dt className="text-sm text-muted">Work</dt><dd>{job.description}</dd></div>
                {job.notes && <div className="sm:col-span-2"><dt className="text-sm text-muted">Invoice notes</dt><dd className="whitespace-pre-wrap">{job.notes}</dd></div>}
                {job.job_card_notes && <div className="sm:col-span-2"><dt className="text-sm text-muted">Job card notes</dt><dd className="whitespace-pre-wrap">{job.job_card_notes}</dd></div>}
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
                  notes: job.notes ?? "",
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
                comment: l.comment, job_card_comment: l.job_card_comment,
                quantity: Number(l.quantity), unit_price: Number(l.unit_price), line_amount: Number(l.line_amount),
                line_subtotal: l.line_subtotal === null ? null : Number(l.line_subtotal),
                line_gst: l.line_gst === null ? null : Number(l.line_gst),
                updated_at: l.updated_at,
              }))}
              locked={locked || job.voided}
              inc={inc}
              stored={locked ? { subtotal: Number(job.subtotal), gst: Number(job.gst), total: Number(job.total) } : null}
              addAction={addLine.bind(null, id)}
              removeAction={deleteLine.bind(null, id)}
              updateAction={updateLine.bind(null, id)}
            />
            {!locked && (isInvoice || isCredit) && !job.voided && (
              <div className="border-t border-line">
                {canTakeMoney ? (
                  <FinaliseForm action={finaliseJob.bind(null, id)} totalCents={lineTotalCents} totalLabel={money(lineTotalCents / 100)} credit={isCredit}
                    depositsLabel={deposits > 0 ? money(deposits) : undefined} />
                ) : (
                  <p className="p-4 text-sm text-muted">An advisor or admin finalises the invoice when the job is done.</p>
                )}
              </div>
            )}
            {!locked && job.doc_type === "quote" && !job.voided && (
              <form action={convertQuote.bind(null, id)} className="flex flex-wrap items-center gap-3 border-t border-line p-4">
                <button className="rounded bg-accent px-4 py-1.5 font-bold text-white hover:bg-accent-dark">Turn into job card</button>
                <span className="text-sm text-muted">Customer accepted? It keeps this number and its lines.</span>
              </form>
            )}
            {!locked && isInvoice && !job.voided && payments.data!.length === 0 && (
              <form action={convertToQuote.bind(null, id)} className="flex flex-wrap items-center gap-3 border-t border-line p-4">
                <button className="rounded border border-line bg-white px-4 py-1.5 hover:bg-panel-head">Turn into quote</button>
                <span className="text-sm text-muted">Keeps this number and its lines.</span>
              </form>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          {!locked && isInvoice && !job.voided && (canTakeMoney || payments.data!.length > 0) && (
            <section className={panel}>
              <h2 className={head}>Deposits</h2>
              {payments.data!.length > 0 ? (
                <ul className="text-sm">
                  {payments.data!.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 border-b border-line px-4 py-1.5">
                      <span className="shrink-0 whitespace-nowrap">{ddmmyyyy(p.paid_on)}</span>
                      <span className="min-w-0 text-muted">{PAYMENT_METHODS.find(([m]) => m === p.method)?.[1] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}</span>
                      <span className="ml-auto shrink-0 whitespace-nowrap">{money(p.amount)}</span>
                      {staff?.role === "admin" && (
                        <form action={deletePayment.bind(null, id, p.id)}>
                          <button className="text-xs text-muted hover:text-red-700" aria-label="Remove deposit" title="Remove (entered by mistake)">✕</button>
                        </form>
                      )}
                    </li>
                  ))}
                  <li className="flex px-4 py-1.5 font-bold">Total deposits<span className="ml-auto whitespace-nowrap">{money(deposits)}</span></li>
                </ul>
              ) : (
                <p className="px-4 pt-3 text-sm text-muted">No deposit taken.</p>
              )}
              {canTakeMoney && <PaymentForm action={recordPayment.bind(null, id)} balance="0" today={todayISO()} deposit />}
            </section>
          )}
          {!locked && !job.voided && canTakeMoney && (
            <section className={panel}>
              <h2 className={head}>Void {job.doc_type === "quote" ? "quote" : isCredit ? "credit note" : "job card"}</h2>
              <p className="px-4 pt-3 text-xs text-muted">Job cards aren&apos;t deleted. Voiding keeps it on file, marked VOID, and takes it off the open lists.</p>
              <VoidForm action={voidInvoice.bind(null, id)} what={job.doc_type === "quote" ? "quote" : isCredit ? "credit note" : "job card"} />
            </section>
          )}
          {job.voided && (
            <section className={panel}>
              <h2 className={`${head} border-t-red-700`}>Voided</h2>
              <p className="p-4 text-sm">
                {job.void_reason}
                {job.voided_at && <span className="block text-muted">on {ddmmyyyy(job.voided_at.slice(0, 10))}</span>}
              </p>
              {locked && isInvoice && (
                <form action={copyToNewJob.bind(null, id)} className="px-4 pb-4">
                  <button className="rounded border border-line bg-white px-3 py-1.5 text-sm hover:bg-panel-head">Copy to a new job card</button>
                </form>
              )}
            </section>
          )}
          {locked && (isInvoice || isCredit) && !job.voided && xeroConfigured() && (
            <p className="rounded border border-line bg-panel px-4 py-2 text-sm">
              <span className="text-muted">Xero: </span>
              {job.xero_invoice_id ? "in Xero"
                : job.imported_id ? "from Workshop Software (not sent from here)"
                : job.xero_sync_status === "failed" || job.xero_sync_status === "sending"
                  ? <Link href="/xero" className="text-red-700 underline">{job.xero_error ?? "not sent"}</Link>
                : job.needs_xero_sync ? "waiting to be sent" : "not sent"}
            </p>
          )}
          {locked && (isInvoice || isCredit) && !job.voided && (
            <section className={panel}>
              <h2 className={head}>{isCredit ? "Refund" : "Payments"}</h2>
              <dl className="grid grid-cols-2 gap-1 px-4 pt-3 text-sm">
                <dt className="text-muted">{isCredit ? "Credit total" : "Total"}</dt><dd className="text-right">{money(job.total)}</dd>
                {isCredit && Number(job.credit_applied) > 0 && (<><dt className="text-muted">Taken off invoice</dt><dd className="text-right">{money(job.credit_applied)}</dd></>)}
                {!isCredit && credited > 0 && (<><dt className="text-muted">Credited</dt><dd className="text-right">{money(credited)}</dd></>)}
                <dt className="text-muted">{isCredit ? "Refunded" : "Paid"}</dt><dd className="text-right">{money(settled)}</dd>
                <dt className="font-bold">{isCredit ? "Refund owed" : "Balance due"}</dt>
                <dd className={`text-right font-bold ${Number(job.balance_due) > 0 ? "text-red-700" : "text-emerald-700"}`}>{money(job.balance_due)}</dd>
              </dl>
              {payments.data!.length > 0 && (
                <ul className="mt-2 border-t border-line text-sm">
                  {payments.data!.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 border-b border-line px-4 py-1.5 last:border-b-0">
                      <span className="shrink-0 whitespace-nowrap">{ddmmyyyy(p.paid_on)}</span>
                      <span className="min-w-0 text-muted">{PAYMENT_METHODS.find(([m]) => m === p.method)?.[1] ?? p.method}{p.reference ? ` · ${p.reference}` : ""}</span>
                      <span className="ml-auto shrink-0 whitespace-nowrap">{money(p.amount)}</span>
                      {staff?.role === "admin" && (
                        <form action={deletePayment.bind(null, id, p.id)}>
                          <button className="text-xs text-muted hover:text-red-700" aria-label="Remove payment" title="Remove (entered by mistake)">✕</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {isInvoice && settled > 0 && payments.data!.length === 0 && (
                <p className="px-4 pt-2 text-xs text-muted">Paid in Workshop Software before the move.</p>
              )}
              {canTakeMoney && (!isCredit || Number(job.balance_due) > 0) && (
                <PaymentForm action={recordPayment.bind(null, id)} balance={Number(job.balance_due).toFixed(2)} today={todayISO()} refund={isCredit} />
              )}
            </section>
          )}
          {locked && isInvoice && (credits.data!.length > 0 || (canTakeMoney && !job.voided)) && (
            <section className={panel}>
              <h2 className={head}>Credit notes{voidable ? " and void" : ""}</h2>
              {credits.data!.length > 0 && (
                <ul className="text-sm">
                  {credits.data!.map((cn) => (
                    <li key={cn.id} className="flex border-b border-line px-4 py-1.5">
                      <Link href={`/jobs/${cn.id}`} className="text-accent hover:underline">
                        {cn.finalised_at ? `Credit note ${cn.invoice_number}` : `Draft credit note ${cn.job_card_number ?? ""}`}
                      </Link>
                      <span className="ml-auto">{cn.finalised_at ? money(cn.total) : "not finalised"}</span>
                    </li>
                  ))}
                </ul>
              )}
              {canTakeMoney && !job.voided && (
                <>
                  <form action={createCreditNote.bind(null, id)} className="px-4 pt-3 text-sm">
                    <button className="rounded border border-accent px-3 py-1.5 text-accent hover:bg-teal-50">+ Credit note</button>
                    <p className="mt-1 text-xs text-muted">Copies this invoice&apos;s lines. Remove what isn&apos;t being credited, then finalise it.</p>
                  </form>
                  {voidable ? (
                    <VoidForm action={voidInvoice.bind(null, id)} copy />
                  ) : (
                    <p className="p-4 text-xs text-muted">
                      {job.imported_id ? "Imported from Workshop Software (already in Xero), so it can't be voided here." : "Has payments or credits, so it can't be voided."}
                      {" "}Use a credit note to correct it.
                    </p>
                  )}
                </>
              )}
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
                  {job.voided ? (
                    v.next_service && <p className="mt-1">Next service due {ddmmyyyy(v.next_service)}</p>
                  ) : (
                    <NextServiceForm
                      action={setNextService.bind(null, id, v.id)}
                      date={v.next_service ?? ""}
                      km={v.next_service_km?.toString() ?? ""}
                      odometer={job.odometer ?? v.odometer ?? null}
                      today={todayISO()}
                    />
                  )}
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
          {(staff?.role === "admin" || staff?.role === "advisor") && !job.voided && (locked || !isCredit) && (
            <section className={panel}>
              <h2 className={head}>Email to customer</h2>
              <EmailForm action={emailDocument.bind(null, id)} email={c?.email ?? ""} what={docName} />
            </section>
          )}
          {canDeleteTest && (
            <section className={panel}>
              <h2 className={`${head} border-t-red-700`}>Delete (test data) · developer mode</h2>
              <p className="px-4 pt-3 text-xs text-muted">
                Only before go-live, for documents made while testing. It goes for good, with its lines and payments, and
                its number is freed. Switches off once the cutover date is set.
              </p>
              <DeleteTestForm action={deleteTestDocument.bind(null, id)} what={docName} />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
