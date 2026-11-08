"use client";

import Link from "next/link";
import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../submit-button";

export type CustomerValues = Record<
  "customer_type" | "first_name" | "last_name" | "company_name" | "mobile" | "phone" | "email" | "address1" |
  "suburb" | "state" | "postcode" | "preferred_contact" | "cash_or_account" | "abn" | "notes", string>;

const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";
const label = "flex flex-col gap-1 text-sm";

/** Add or edit a customer. Keeps typed input on errors; warns about likely duplicates. */
export function CustomerForm({
  action, values, updatedAt, saved, returnTo, submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  values: CustomerValues;
  updatedAt?: string; // editing: enables the "someone else saved" check
  saved?: boolean;
  returnTo?: string; // adding from another page (e.g. a booking): go back there after saving
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = { ...values, ...state.values } as CustomerValues & { confirm_new?: string };
  const okMessage = state.ok ?? (state.n === 0 && !state.error && saved ? "Saved." : undefined);

  return (
    <form key={state.n} action={formAction} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
      {updatedAt && <input type="hidden" name="updated_at" value={updatedAt} />}
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      {(state.error || okMessage) && (
        <div role={state.error ? "alert" : "status"} className={`rounded border p-2 text-sm sm:col-span-2 lg:col-span-4 ${state.error ? (state.conflict || state.matches ? "border-amber-300 bg-amber-50" : "border-red-300 bg-red-50") : "border-teal-300 bg-teal-50"}`}>
          {state.error ?? okMessage}
          {state.matches && (
            <ul className="mt-2 list-disc pl-5">
              {state.matches.map((m) => <li key={m.href}><Link href={m.href} className="text-accent underline">{m.label}</Link></li>)}
            </ul>
          )}
        </div>
      )}
      <label className={label}>
        Type
        <select name="customer_type" defaultValue={v.customer_type} className={field}>
          <option value="individual">Person</option>
          <option value="company">Company</option>
        </select>
      </label>
      <label className={label}>First name<input name="first_name" defaultValue={v.first_name} className={field} /></label>
      <label className={label}>Last name<input name="last_name" defaultValue={v.last_name} className={field} /></label>
      <label className={label}>Company<input name="company_name" defaultValue={v.company_name} className={field} /></label>
      <label className={label}>Mobile<input name="mobile" type="tel" defaultValue={v.mobile} className={field} /></label>
      <label className={label}>Other phone<input name="phone" type="tel" defaultValue={v.phone} className={field} /></label>
      <label className={`${label} sm:col-span-2`}>Email<input name="email" type="email" defaultValue={v.email} className={field} /></label>
      <label className={`${label} sm:col-span-2`}>Street address<input name="address1" defaultValue={v.address1} className={field} /></label>
      <label className={label}>Suburb<input name="suburb" defaultValue={v.suburb} className={field} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>State<input name="state" defaultValue={v.state} maxLength={3} className={field} /></label>
        <label className={label}>Postcode<input name="postcode" inputMode="numeric" defaultValue={v.postcode} className={field} /></label>
      </div>
      <label className={label}>
        Reminders by
        <select name="preferred_contact" defaultValue={v.preferred_contact} className={field}>
          <option value="sms">SMS</option>
          <option value="email">Email</option>
          <option value="document">Letter</option>
          <option value="none">None (opted out)</option>
        </select>
      </label>
      <label className={label}>
        Pays by
        <select name="cash_or_account" defaultValue={v.cash_or_account} className={field}>
          <option value="cash">Cash (pays on pickup)</option>
          <option value="account">Account</option>
        </select>
      </label>
      <label className={label}>ABN<input name="abn" defaultValue={v.abn} className={field} /></label>
      <label className={`${label} sm:col-span-2 lg:col-span-4`}>Notes<textarea name="notes" rows={2} defaultValue={v.notes} className={field} /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
        <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">{submitLabel}</SubmitButton>
        {state.matches && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm_new" /> This is a new customer</label>
        )}
        {state.conflict && (
          <>
            <button name="force" value="1" className="rounded border border-amber-400 px-4 py-1.5">Save mine anyway</button>
            <button type="button" onClick={() => location.reload()} className="rounded border border-line bg-btn px-4 py-1.5">Reload</button>
          </>
        )}
      </div>
    </form>
  );
}
