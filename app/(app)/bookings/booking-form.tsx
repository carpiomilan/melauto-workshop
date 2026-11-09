"use client";

import Link from "next/link";
import { useActionState } from "react";
import { initialFormState, type FormState } from "@/lib/form-state";
import { hhmm } from "@/lib/time";
import { SubmitButton } from "../../submit-button";
import { SearchPicker } from "../search/search-picker";
import { searchVehicles, type Option } from "../search/actions";

export type MechanicOption = { id: string; full_name: string };
export type BookingDefaults = {
  vehicleId: string;
  date: string;
  startMin: number;
  duration: number;
  staffId: string;
  title: string;
  notes: string;
};

const DURATIONS = [30, 60, 90, 120, 180, 240, 480];
const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + (m || 0); };
const durationLabel = (m: number) => (m < 60 ? `${m} min` : `${m / 60} hr${m > 60 ? "s" : ""}`.replace(".5 hrs", "½ hrs"));
const field = "w-full min-w-0 rounded border border-line px-2 py-1.5";

export function BookingForm({
  action, vehicle, customer, mechanics, defaults, updatedAt, saved, submitLabel, children,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  vehicle?: Option | null; // the booking's current vehicle, when editing
  customer?: { id: string; name: string } | null; // started from a customer page
  mechanics: MechanicOption[];
  defaults: BookingDefaults;
  updatedAt?: string; // set when editing: enables the "someone else saved" check
  saved?: boolean;
  submitLabel: string;
  children?: React.ReactNode;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  // Field values: what the user typed if the last save failed, otherwise the record.
  const v = {
    vehicle_id: defaults.vehicleId, date: defaults.date, time: hhmm(defaults.startMin),
    duration: String(defaults.duration), staff_id: defaults.staffId, title: defaults.title, notes: defaults.notes,
    ...state.values,
  };
  const duration = Number(v.duration);
  // After a failed save, keep the vehicle the user had picked.
  const chosenVehicle = state.values
    ? (state.values.vehicle_id ? { id: state.values.vehicle_id, label: state.values.vehicle_id_label ?? "" } : null)
    : vehicle ?? null;
  const okMessage = state.ok ?? (state.n === 0 && !state.error && saved ? "Saved." : undefined);

  return (
    <form key={state.n} action={formAction} className="grid max-w-2xl gap-4 p-4 sm:grid-cols-2">
      {updatedAt && <input type="hidden" name="updated_at" value={updatedAt} />}
      {customer && <input type="hidden" name="customer_id" value={customer.id} />}
      {customer && <p className="text-sm sm:col-span-2">Customer: <strong>{customer.name}</strong> <span className="text-muted">(pick their car below, or leave it blank)</span></p>}
      {(state.error || okMessage) && (
        <p role={state.error ? "alert" : "status"} className={`rounded border p-2 sm:col-span-2 ${state.error ? (state.conflict ? "border-amber-300 bg-amber-50" : "border-red-300 bg-red-50") : "border-teal-300 bg-teal-50"}`}>
          {state.error ?? okMessage}
        </p>
      )}
      <div className="flex flex-col gap-1 sm:col-span-2">
        Vehicle
        <SearchPicker
          name="vehicle_id"
          search={searchVehicles}
          initial={chosenVehicle}
          placeholder="Type a rego, name or phone…"
          emptyLabel="No vehicle yet (fine for a phone booking)"
          footer={
            <Link
              href={`/customers/new?return_to=${encodeURIComponent(`/vehicles/new?return_to=${encodeURIComponent(`/bookings/new?date=${v.date}&time=${toMinutes(v.time)}${v.staff_id ? `&staff=${v.staff_id}` : ""}`)}`)}`}
              className="text-accent hover:underline"
            >
              + New customer &amp; vehicle (walk-in)
            </Link>
          }
        />
      </div>
      <label className="flex flex-col gap-1">
        Date
        <input type="date" name="date" required defaultValue={v.date} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        Start time
        <input type="time" name="time" required step={900} defaultValue={v.time} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        Length
        <select name="duration" defaultValue={v.duration} className={field}>
          {!DURATIONS.includes(duration) && <option value={v.duration}>{v.duration} min</option>}
          {DURATIONS.map((d) => <option key={d} value={d}>{durationLabel(d)}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Mechanic
        <select name="staff_id" defaultValue={v.staff_id} className={field}>
          <option value="">Unassigned</option>
          {mechanics.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        What&apos;s it for
        <input name="title" defaultValue={v.title} placeholder="e.g. Logbook service, check brakes" className={field} />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        Notes
        <textarea name="notes" rows={3} defaultValue={v.notes} className={field} />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">
          {submitLabel}
        </SubmitButton>
        {state.conflict && (
          <>
            <button name="force" value="1" className="rounded border border-amber-400 px-4 py-1.5">Save mine anyway</button>
            <button type="button" onClick={() => location.reload()} className="rounded border border-line bg-btn px-4 py-1.5">Reload</button>
          </>
        )}
        <Link href={`/diary?date=${defaults.date}`} className="rounded border border-line bg-btn px-4 py-1.5">Back to diary</Link>
        {children}
      </div>
    </form>
  );
}
