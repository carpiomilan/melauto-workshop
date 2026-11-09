"use client";

import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../../submit-button";
import { PAYMENT_METHODS } from "../statuses";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";

function Message({ state }: { state: FormState }) {
  if (!state.error && !state.ok) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`rounded border p-2 text-sm ${state.error ? "border-red-300 bg-red-50" : "border-teal-300 bg-teal-50"}`}>
      {state.error ?? state.ok}
    </p>
  );
}

/** Turns the job card into a tax invoice. Asks once, because it can't be undone. */
export function FinaliseForm({ action, totalCents, totalLabel, credit = false, depositsLabel }: { action: Action; totalCents: number; totalLabel: string; credit?: boolean; depositsLabel?: string }) {
  const what = credit ? "credit note" : "invoice";
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(`Finalise this ${what} for ${totalLabel}?\n\nIt gets a number and can't be changed afterwards.`)) e.preventDefault();
      }}
      className="grid gap-2 p-4"
    >
      <input type="hidden" name="expected_total_cents" value={totalCents} />
      <Message state={state} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Finalising…" className="rounded bg-accent px-4 py-1.5 font-bold text-white hover:bg-accent-dark">
          Finalise {what} ({totalLabel})
        </SubmitButton>
        <span className="text-sm text-muted">
          Totals, invoice number and today&apos;s date are set when you finalise.{depositsLabel && ` Deposits of ${depositsLabel} come off the balance.`}
        </span>
      </div>
    </form>
  );
}

/** Records a payment. Defaults to paying off the balance today. */
export function PaymentForm({ action, balance, today, refund = false, deposit = false }: { action: Action; balance: string; today: string; refund?: boolean; deposit?: boolean }) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  return (
    <form key={state.n} action={formAction} className="grid gap-2 p-4 text-sm">
      <Message state={state} />
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">Amount ($)
          <input name="amount" inputMode="decimal" defaultValue={v.amount ?? (Number(balance) > 0 ? balance : "")} className={field} />
        </label>
        <label className="flex flex-col gap-1">How
          <select name="method" defaultValue={v.method ?? "eftpos"} className={field}>
            {PAYMENT_METHODS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
          </select>
        </label>
        <label className="col-span-2 flex flex-col gap-1">Date
          <input name="paid_on" type="date" max={today} defaultValue={v.paid_on ?? today} className={field} />
        </label>
        <label className="col-span-2 flex flex-col gap-1">Reference
          <input name="reference" maxLength={80} defaultValue={v.reference ?? ""} placeholder="Optional" className={field} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Recording…" className="rounded bg-accent px-3 py-1.5 text-white hover:bg-accent-dark">
          {refund ? "Record refund paid" : deposit ? "Record deposit" : "Record payment"}
        </SubmitButton>
        <span className="text-xs text-muted">{refund ? "Money paid back to the customer." : "A refund is a negative amount."}</span>
      </div>
    </form>
  );
}

/** Voids a document (fresh unpaid invoice, or an open job card/quote/draft). One way, so it confirms. */
export function VoidForm({ action, what = "invoice", copy }: { action: Action; what?: string; copy?: boolean }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form
      key={state.n}
      action={formAction}
      onSubmit={(e) => {
        const andCopy = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "copy";
        if (!confirm(`Void this ${what}${andCopy ? " and copy it to a new job card" : ""}?\n\nIt stays on file marked VOID and can't be changed or un-voided.`)) e.preventDefault();
      }}
      className="grid gap-2 p-4 text-sm"
    >
      <Message state={state} />
      <label className="flex flex-col gap-1">Reason for voiding
        <input name="void_reason" required maxLength={200} defaultValue={state.values?.void_reason ?? ""} placeholder={what === "invoice" ? "e.g. Raised against the wrong customer" : "e.g. Customer cancelled"} className={field} />
      </label>
      <div className="flex flex-wrap gap-2">
        {copy && (
          <SubmitButton name="then" value="copy" pendingText="Voiding…" className="rounded bg-accent px-3 py-1.5 font-bold text-white hover:bg-accent-dark">
            Void and copy to a new job card
          </SubmitButton>
        )}
        <SubmitButton pendingText="Voiding…" className="rounded border border-red-700 px-3 py-1.5 text-red-700 hover:bg-red-50">Void {what}</SubmitButton>
      </div>
      {copy && <p className="text-xs text-muted">The copy has the same customer, vehicle, notes and lines. Fix it, then finalise it again (it gets a new number).</p>}
    </form>
  );
}

/** Admins in developer mode, before go-live: delete a test document for good. */
export function DeleteTestForm({ action, what }: { action: Action; what: string }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form
      key={state.n}
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(`Delete this ${what} permanently?\n\nOnly for test data. It can't be undone.`)) e.preventDefault();
      }}
      className="grid gap-2 p-4 text-sm"
    >
      <Message state={state} />
      <div>
        <SubmitButton pendingText="Deleting…" className="rounded bg-red-700 px-3 py-1.5 font-bold text-white hover:bg-red-800">Delete permanently</SubmitButton>
      </div>
    </form>
  );
}

/** Email the document as a PDF; the customer's email is filled in, and can be changed. */
export function EmailForm({ action, email, what }: { action: Action; email: string; what: string }) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = state.values ?? {};
  return (
    <form key={state.n} action={formAction} className="grid gap-2 p-4 text-sm">
      <Message state={state} />
      <label className="flex flex-col gap-1">To
        <input name="to" type="email" required defaultValue={v.to ?? email} placeholder="customer@example.com" className={field} />
      </label>
      <label className="flex flex-col gap-1">Message <span className="text-xs text-muted">(optional, added to the email)</span>
        <textarea name="message" rows={2} defaultValue={v.message} className={field} />
      </label>
      <div>
        <SubmitButton pendingText="Sending…" className="rounded bg-accent px-3 py-1.5 font-bold text-white hover:bg-accent-dark">Email {what} (PDF)</SubmitButton>
      </div>
    </form>
  );
}
