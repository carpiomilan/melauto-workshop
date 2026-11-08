"use client";

import Link from "next/link";
import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../submit-button";
import { SearchPicker } from "../search/search-picker";
import { searchCustomers, type Option } from "../search/actions";

export type VehicleValues = Record<
  "rego" | "rego_state" | "vin" | "make" | "model" | "year" | "colour" | "odometer" | "next_service" | "next_service_km" | "notes", string>;

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";
const label = "flex flex-col gap-1 text-sm";

function Message({ state, savedMessage }: { state: FormState; savedMessage?: string }) {
  const ok = state.ok ?? (state.n === 0 && !state.error ? savedMessage : undefined);
  if (!state.error && !ok) return null;
  const tone = state.error ? (state.conflict || state.matches ? "border-amber-300 bg-amber-50" : "border-red-300 bg-red-50") : "border-teal-300 bg-teal-50";
  return (
    <div role={state.error ? "alert" : "status"} className={`rounded border p-2 text-sm ${tone}`}>
      {state.error ?? ok}
      {state.matches && (
        <ul className="mt-2 list-disc pl-5">
          {state.matches.map((m) => <li key={m.href}><Link href={m.href} className="text-accent underline">{m.label}</Link></li>)}
        </ul>
      )}
    </div>
  );
}

/** Add (with owner picker) or edit a vehicle. Warns on rego/VIN clashes; keeps typed input. */
export function VehicleForm({
  action, values, owner, updatedAt, saved, returnTo, submitLabel,
}: {
  action: Action;
  values: VehicleValues;
  owner?: Option | null; // adding: preselected owner (shows the picker)
  updatedAt?: string; // editing: enables the "someone else saved" check
  saved?: boolean;
  returnTo?: string;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = { ...values, ...state.values } as VehicleValues;
  const adding = updatedAt === undefined;
  const chosenOwner = state.values?.customer_id ? { id: state.values.customer_id, label: state.values.customer_id_label ?? "" } : owner ?? null;
  const regoWarning = state.matches && !/VIN/.test(state.error ?? "");

  return (
    <form key={state.n} action={formAction} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
      {updatedAt && <input type="hidden" name="updated_at" value={updatedAt} />}
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      <div className="sm:col-span-2 lg:col-span-4"><Message state={state} savedMessage={saved ? "Saved." : undefined} /></div>
      {adding && (
        <div className={`${label} sm:col-span-2 lg:col-span-4`}>
          Owner
          <SearchPicker name="customer_id" search={searchCustomers} initial={chosenOwner} placeholder="Type the owner's name or phone…" emptyLabel="Pick the owner (add them first if they're new)" />
        </div>
      )}
      <label className={label}>Rego<input name="rego" defaultValue={v.rego} maxLength={10} className={`${field} uppercase`} /></label>
      <label className={label}>State<input name="rego_state" defaultValue={v.rego_state} maxLength={3} className={`${field} uppercase`} /></label>
      <label className={`${label} sm:col-span-2`}>VIN<input name="vin" defaultValue={v.vin} maxLength={20} className={`${field} uppercase`} /></label>
      <label className={label}>Make<input name="make" defaultValue={v.make} className={field} /></label>
      <label className={label}>Model<input name="model" defaultValue={v.model} className={field} /></label>
      <label className={label}>Year<input name="year" inputMode="numeric" defaultValue={v.year} className={field} /></label>
      <label className={label}>Colour<input name="colour" defaultValue={v.colour} className={field} /></label>
      <label className={label}>Odometer (km)<input name="odometer" inputMode="numeric" defaultValue={v.odometer} className={field} /></label>
      <label className={label}>Next service date<input name="next_service" type="date" defaultValue={v.next_service} className={field} /></label>
      <label className={label}>Next service (km)<input name="next_service_km" inputMode="numeric" defaultValue={v.next_service_km} className={field} /></label>
      <label className={`${label} sm:col-span-2 lg:col-span-4`}>Notes<textarea name="notes" rows={2} defaultValue={v.notes} className={field} /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
        <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">{submitLabel}</SubmitButton>
        {regoWarning && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm_different" /> It&apos;s a different car</label>}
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

/** Change the owner when a car is sold. */
export function ChangeOwnerForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.n} action={formAction} className="grid gap-2 p-4">
      <Message state={state} />
      <SearchPicker name="customer_id" search={searchCustomers} placeholder="Type the new owner's name or phone…" emptyLabel="Sold? Pick the new owner." />
      <div><SubmitButton pendingText="Changing…" className="rounded border border-accent px-3 py-1 text-sm text-accent">Change owner</SubmitButton></div>
    </form>
  );
}
