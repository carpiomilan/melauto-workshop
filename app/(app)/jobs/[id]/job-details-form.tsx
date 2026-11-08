"use client";

import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../../submit-button";
import { JOB_STATUSES } from "../statuses";

const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";

type Defaults = { job_status: string; odometer: string; description: string; notes: string; job_card_notes: string };

export function JobDetailsForm({
  action, defaults, updatedAt, saved,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: Defaults;
  updatedAt: string;
  saved?: boolean;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  // After a failed save, show what the user typed (React resets the form after an action).
  const v = state.values ? { ...defaults, ...state.values } : defaults;
  const okMessage = state.ok ?? (state.n === 0 && !state.error && saved ? "Saved." : undefined);

  return (
    <form key={state.n} action={formAction} className="grid gap-3 p-4 sm:grid-cols-2">
      <input type="hidden" name="updated_at" value={updatedAt} />
      {(state.error || okMessage) && (
        <p role={state.error ? "alert" : "status"} className={`rounded border p-2 sm:col-span-2 ${state.error ? (state.conflict ? "border-amber-300 bg-amber-50" : "border-red-300 bg-red-50") : "border-teal-300 bg-teal-50"}`}>
          {state.error ?? okMessage}
        </p>
      )}
      <label className="flex flex-col gap-1">
        Status
        <select name="job_status" defaultValue={v.job_status} className={field}>
          {JOB_STATUSES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Odometer (km)
        <input name="odometer" inputMode="numeric" defaultValue={v.odometer} className={field} />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        Work requested
        <input name="description" defaultValue={v.description} className={field} />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        Invoice notes (printed for the customer)
        <textarea name="notes" rows={3} defaultValue={v.notes} className={field} />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        Job card notes (for the mechanic)
        <textarea name="job_card_notes" rows={3} defaultValue={v.job_card_notes} className={field} />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">Save</SubmitButton>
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
