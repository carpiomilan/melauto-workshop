"use client";

import { useActionState, useState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { SubmitButton } from "../../../submit-button";

const field = "w-full min-w-0 rounded border border-line px-2 py-1";

/** Next service due, with a quick fill of today + 6 months / odometer + 10,000 km (both editable). */
export function NextServiceForm({ action, date, km, odometer, today }: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  date: string; km: string; odometer: number | null; today: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const [d, setD] = useState(state.values?.next_service ?? date);
  const [k, setK] = useState(state.values?.next_service_km ?? km);
  function quickFill() {
    const t = new Date(`${today}T12:00:00Z`);
    t.setUTCMonth(t.getUTCMonth() + 6);
    setD(t.toISOString().slice(0, 10));
    if (odometer) setK(String(odometer + 10_000));
  }
  return (
    <form action={formAction} className="mt-3 grid gap-2 border-t border-line pt-3">
      <div className="flex items-center justify-between">
        <span className="font-bold">Next service</span>
        <button type="button" onClick={quickFill} className="text-xs text-accent hover:underline">+6 months / +10,000 km</button>
      </div>
      {state.error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-1.5 text-xs">{state.error}</p>}
      {state.ok && <p role="status" className="rounded border border-teal-300 bg-teal-50 p-1.5 text-xs">{state.ok}</p>}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-xs">Date<input name="next_service" type="date" value={d} onChange={(e) => setD(e.target.value)} className={field} /></label>
        <label className="flex min-w-0 flex-col gap-1 text-xs">Km<input name="next_service_km" inputMode="numeric" value={k} onChange={(e) => setK(e.target.value)} className={field} /></label>
      </div>
      <div><SubmitButton pendingText="Saving…" className="rounded border border-line bg-white px-3 py-1 text-xs hover:bg-panel-head">Save next service</SubmitButton></div>
    </form>
  );
}
