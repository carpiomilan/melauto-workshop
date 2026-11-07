import Link from "next/link";
import { SubmitButton } from "../../submit-button";
import { hhmm } from "@/lib/time";

export type VehicleOption = { id: string; label: string };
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
const durationLabel = (m: number) => (m < 60 ? `${m} min` : `${m / 60} hr${m > 60 ? "s" : ""}`.replace(".5 hrs", "½ hrs"));
const field = "w-full rounded border border-line px-2 py-1.5";

export function BookingForm({
  action, vehicles, mechanics, defaults, submitLabel, children,
}: {
  action: (formData: FormData) => Promise<void>;
  vehicles: VehicleOption[];
  mechanics: MechanicOption[];
  defaults: BookingDefaults;
  submitLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <form action={action} className="grid max-w-2xl gap-4 p-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1 sm:col-span-2">
        Vehicle
        <select name="vehicle_id" defaultValue={defaults.vehicleId} className={field}>
          <option value="">(No vehicle yet)</option>
          {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Date
        <input type="date" name="date" required defaultValue={defaults.date} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        Start time
        <input type="time" name="time" required step={900} defaultValue={hhmm(defaults.startMin)} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        Length
        <select name="duration" defaultValue={String(defaults.duration)} className={field}>
          {!DURATIONS.includes(defaults.duration) && <option value={defaults.duration}>{defaults.duration} min</option>}
          {DURATIONS.map((d) => <option key={d} value={d}>{durationLabel(d)}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Mechanic
        <select name="staff_id" defaultValue={defaults.staffId} className={field}>
          <option value="">Unassigned</option>
          {mechanics.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        What&apos;s it for
        <input name="title" defaultValue={defaults.title} placeholder="e.g. Logbook service, check brakes" className={field} />
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        Notes
        <textarea name="notes" rows={3} defaultValue={defaults.notes} className={field} />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <SubmitButton pendingText="Saving…" className="rounded bg-accent px-4 py-1.5 text-white hover:bg-accent-dark">
          {submitLabel}
        </SubmitButton>
        <Link href={`/diary?date=${defaults.date}`} className="rounded border border-line bg-btn px-4 py-1.5">Back to diary</Link>
        {children}
      </div>
    </form>
  );
}
