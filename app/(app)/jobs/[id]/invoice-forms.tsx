"use client";

import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../../submit-button";
import { PAYMENT_METHODS } from "../statuses";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
const field = "w-full rounded border border-line px-2 py-1.5";

function Message({ state }: { state: FormState }) {
  if (!state.error && !state.ok) return null;
  return (
    <p role={state.error ? "alert" : "status"} className={`rounded border p-2 text-sm ${state.error ? "border-red-300 bg-red-50" : "border-teal-300 bg-teal-50"}`}>
      {state.error ?? state.ok}
    </p>
  );
}

/** Turns the job card into a tax invoice. Asks once, because it can't be undone. */
export function FinaliseForm({ action, totalCents, totalLabel }: { action: Action; totalCents: number; totalLabel: string }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(`Finalise this invoice for ${totalLabel}?\n\nIt gets an invoice number and can't be changed afterwards.`)) e.preventDefault();
      }}
      className="grid gap-2 p-4"
    >
      <input type="hidden" name="expected_total_cents" value={totalCents} />
      <Message state={state} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText="Finalising…" className="rounded bg-accent px-4 py-1.5 font-bold text-white hover:bg-accent-dark">
          Finalise invoice ({totalLabel})
        </SubmitButton>
        <span className="text-sm text-muted">Totals, invoice number and today&apos;s date are set when you finalise.</span>
      </div>
    </form>
  );
}

/** Records a payment. Defaults to paying off the balance today. */
export function PaymentForm({ action, balance, today }: { action: Action; balance: string; today: string }) {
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
        <label className="flex flex-col gap-1">Date
          <input name="paid_on" type="date" max={today} defaultValue={v.paid_on ?? today} className={field} />
        </label>
        <label className="flex flex-col gap-1">Reference
          <input name="reference" maxLength={80} defaultValue={v.reference ?? ""} placeholder="Optional" className={field} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Recording…" className="rounded bg-accent px-3 py-1.5 text-white hover:bg-accent-dark">Record payment</SubmitButton>
        <span className="text-xs text-muted">A refund is a negative amount.</span>
      </div>
    </form>
  );
}
