import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { ddmmyyyy, money } from "@/lib/format";
import { xeroConfigured } from "@/lib/xero";
import { SubmitButton } from "../../submit-button";
import { markEnteredByHand, retry, sendNow } from "./actions";

const panel = "overflow-hidden rounded border border-line bg-panel";
const head = "border-t-2 border-t-accent bg-panel-head px-4 py-2 font-bold";
const btn = "rounded border border-line bg-white px-2 py-1 text-sm whitespace-nowrap hover:bg-panel-head";

export default async function XeroPage({ searchParams }: PageProps<"/xero">) {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin" && staff?.role !== "advisor") {
    return <p className="rounded border border-line bg-panel p-6">Only advisors and admins can see the Xero sync.</p>;
  }
  if (!xeroConfigured()) {
    return <p className="rounded border border-line bg-panel p-6">Xero isn&apos;t connected yet.</p>;
  }
  const { result } = await searchParams;

  const [settings, waitingDocs, waitingPayments, badDocs, badPayments] = await Promise.all([
    supabase.from("xero_settings").select("key, value, note").order("key"),
    supabase.from("invoices").select("id", { count: "exact", head: true })
      .eq("needs_xero_sync", true).eq("voided", false).is("xero_invoice_id", null).is("xero_sync_status", null),
    supabase.from("payments").select("id", { count: "exact", head: true })
      .is("xero_payment_id", null).is("imported_id", null).is("xero_sync_status", null),
    supabase.from("invoices").select("id, doc_type, invoice_number, post_date, total, xero_sync_status, xero_error")
      .in("xero_sync_status", ["failed", "sending"]).order("post_date").limit(100),
    supabase.from("payments").select("id, invoice_id, paid_on, amount, xero_sync_status, xero_error, invoices(invoice_number, job_card_number)")
      .in("xero_sync_status", ["failed", "sending", "manual"]).order("paid_on").limit(100),
  ]);
  for (const r of [settings, waitingDocs, waitingPayments, badDocs, badPayments]) if (r.error) throw r.error;
  const cutover = settings.data!.find((s) => s.key === "cutover_date")?.value;
  const problems = badDocs.data!.length + badPayments.data!.length;

  return (
    <div className="grid gap-4">
      <section className={panel}>
        <h1 className={`${head} text-lg`}>Xero</h1>
        <div className="grid gap-3 p-4 text-sm">
          {!xeroConfigured() ? (
            <p>Not connected. Nothing is sent until the Xero app&apos;s client ID and secret are added to the server settings.</p>
          ) : !cutover ? (
            <p>Connected, but nothing is sent until the cutover date is set (Xero settings below).</p>
          ) : (
            <p>
              Finalised invoices, credit notes and payments go to Xero by themselves a few seconds after they&apos;re saved.
              Nothing dated before the cutover ({ddmmyyyy(cutover)}) or imported from Workshop Software is ever sent.
            </p>
          )}
          {result && <p role="status" className="rounded border border-teal-300 bg-teal-50 p-2">{result}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <span>Waiting: {waitingDocs.count} invoice{waitingDocs.count === 1 ? "" : "s"}, {waitingPayments.count} payment{waitingPayments.count === 1 ? "" : "s"}</span>
            <form action={sendNow}>
              <SubmitButton pendingText="Sending…" className="rounded bg-accent px-3 py-1.5 font-bold text-white">Send now</SubmitButton>
            </form>
          </div>
        </div>
      </section>

      <section className={panel}>
        <h2 className={head}>Needs attention ({problems})</h2>
        {problems === 0 ? (
          <p className="p-4 text-sm text-muted">Nothing. Everything sent went through.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {badDocs.data!.map((d) => (
              <li key={d.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-2">
                <Link href={`/jobs/${d.id}`} className="font-bold text-accent hover:underline">
                  {d.doc_type === "credit_note" ? "Credit note" : "Invoice"} {d.invoice_number}
                </Link>
                <span className="text-muted">{d.post_date && ddmmyyyy(d.post_date)} · {money(d.total)}</span>
                <span className="min-w-0 flex-1 basis-64">{d.xero_error}</span>
                <form action={retry.bind(null, "invoices", d.id)}>
                  <SubmitButton pendingText="Sending…" className={btn}>Retry</SubmitButton>
                </form>
              </li>
            ))}
            {badPayments.data!.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-2">
                <Link href={`/jobs/${p.invoice_id}`} className="font-bold text-accent hover:underline">
                  {Number(p.amount) < 0 ? "Refund" : "Payment"} on {p.invoices?.invoice_number ?? p.invoices?.job_card_number}
                </Link>
                <span className="text-muted">{ddmmyyyy(p.paid_on)} · {money(p.amount)}</span>
                <span className="min-w-0 flex-1 basis-64">{p.xero_error}</span>
                {p.xero_sync_status === "manual" ? (
                  <form action={markEnteredByHand.bind(null, p.id)}>
                    <SubmitButton pendingText="Saving…" className={btn}>Done in Xero</SubmitButton>
                  </form>
                ) : (
                  <form action={retry.bind(null, "payments", p.id)}>
                    <SubmitButton pendingText="Sending…" className={btn}>Retry</SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={panel}>
        <h2 className={head}>Xero settings</h2>
        <p className="px-4 pt-3 text-sm text-muted">
          From the accountant. Account codes are Xero account codes; tax types are Xero tax types. An admin changes them in
          the database (table <code>xero_settings</code>).
        </p>
        <table className="m-4 text-sm">
          <tbody>
            {settings.data!.map((s) => (
              <tr key={s.key} className="border-b border-line">
                <th className="py-1 pr-4 text-left font-normal text-muted">{s.key}</th>
                <td className="py-1 pr-4 font-bold">{s.value}</td>
                <td className="py-1 text-muted">{s.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
