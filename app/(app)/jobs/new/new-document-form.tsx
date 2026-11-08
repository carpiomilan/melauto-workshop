"use client";

import { useActionState } from "react";
import { initialFormState } from "@/lib/form-state";
import { SubmitButton } from "../../../submit-button";
import { SearchPicker } from "../../search/search-picker";
import { searchCustomers, searchVehicles, type Option } from "../../search/actions";
import { createDocument } from "../actions";

const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";

export function NewDocumentForm({ docType, vehicle, customer }: { docType: "invoice" | "quote"; vehicle: Option | null; customer: Option | null }) {
  const [state, formAction] = useActionState(createDocument, initialFormState);
  const v = state.values ?? {};
  const type = v.doc_type ?? docType;
  return (
    <form key={state.n} action={formAction} className="grid gap-4 p-4 sm:grid-cols-2">
      {state.error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 sm:col-span-2">{state.error}</p>}
      <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
        <legend className="mb-1 text-sm">Type</legend>
        <label className="flex items-center gap-2"><input type="radio" name="doc_type" value="invoice" defaultChecked={type !== "quote"} /> Invoice (job card)</label>
        <label className="flex items-center gap-2"><input type="radio" name="doc_type" value="quote" defaultChecked={type === "quote"} /> Quote</label>
        <span className="text-sm text-muted">Credit: open the invoice being credited and press <strong>+ Credit note</strong>.</span>
      </fieldset>
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        Vehicle
        <SearchPicker name="vehicle_id" search={searchVehicles} initial={v.vehicle_id ? { id: v.vehicle_id, label: v.vehicle_id_label ?? "" } : vehicle}
          placeholder="Rego, make, model or owner…" emptyLabel="Or leave blank for a counter sale" />
      </div>
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        Customer
        <SearchPicker name="customer_id" search={searchCustomers} initial={v.customer_id ? { id: v.customer_id, label: v.customer_id_label ?? "" } : customer}
          placeholder="Name, phone or email…" emptyLabel="Leave blank to use the vehicle's owner" />
      </div>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        Work requested
        <input name="description" defaultValue={v.description} className={field} />
      </label>
      <div className="sm:col-span-2">
        <SubmitButton pendingText="Creating…" className="rounded bg-accent px-4 py-1.5 font-bold text-white hover:bg-accent-dark">Create</SubmitButton>
      </div>
    </form>
  );
}
