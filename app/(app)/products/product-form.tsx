"use client";

import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../submit-button";

export type ProductValues = Record<"item_code" | "description" | "brand" | "product_type" | "retail_price" | "cost" | "comment" | "job_card_comment", string> & { gst_free: boolean; active: boolean };

const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";
const label = "flex min-w-0 flex-col gap-1 text-sm";
const TYPES = [["labour", "Labour"], ["part", "Part"], ["consumable", "Consumable"], ["accessory", "Accessory"], ["tyre", "Tyre"], ["sublet", "Sublet"]] as const;

export function ProductForm({ action, values, updatedAt, saved, submitLabel }: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  values: ProductValues;
  updatedAt?: string;
  saved?: boolean;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const s = state.values;
  // After a failed save, show what was typed (checkboxes: present = ticked).
  const v = s ? { ...values, ...s, gst_free: s.gst_free === "on", active: s.active === "on" } : values;
  const okMessage = state.ok ?? (state.n === 0 && !state.error && saved ? "Saved." : undefined);

  return (
    <form key={state.n} action={formAction} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
      {updatedAt && <input type="hidden" name="updated_at" value={updatedAt} />}
      {(state.error || okMessage) && (
        <p role={state.error ? "alert" : "status"} className={`rounded border p-2 text-sm sm:col-span-2 lg:col-span-4 ${state.error ? (state.conflict ? "border-amber-300 bg-amber-50" : "border-red-300 bg-red-50") : "border-teal-300 bg-teal-50"}`}>
          {state.error ?? okMessage}
        </p>
      )}
      <label className={label}>Item code<input name="item_code" required defaultValue={v.item_code} className={`${field} uppercase`} /></label>
      <label className={`${label} sm:col-span-2`}>Description<input name="description" defaultValue={v.description} className={field} /></label>
      <label className={label}>
        Type
        <select name="product_type" defaultValue={v.product_type} className={field}>
          {TYPES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      <label className={label}>Brand<input name="brand" defaultValue={v.brand} className={field} /></label>
      <label className={label}>Price (inc GST)<input name="retail_price" inputMode="decimal" defaultValue={v.retail_price} placeholder="0.00" className={field} /></label>
      <label className={label}>Cost (ex GST)<input name="cost" inputMode="decimal" defaultValue={v.cost} placeholder="For profit on the sales report" className={field} /></label>
      <div className="flex flex-col justify-end gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="gst_free" defaultChecked={v.gst_free} /> GST-free</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={v.active} /> Active (shows when adding lines)</label>
      </div>
      <label className={`${label} sm:col-span-2`}>Comment (prints under the line)<textarea name="comment" rows={4} defaultValue={v.comment} placeholder="e.g. what a full service covers" className={field} /></label>
      <label className={`${label} sm:col-span-2`}>Mechanic note (job card only)<textarea name="job_card_comment" rows={4} defaultValue={v.job_card_comment} className={field} /></label>
      <p className="text-xs text-muted sm:col-span-2 lg:col-span-4">
        These are the defaults when the product is added to a job card. Changing them doesn&apos;t change job cards or invoices it&apos;s already on.
      </p>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
        <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">{submitLabel}</SubmitButton>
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
