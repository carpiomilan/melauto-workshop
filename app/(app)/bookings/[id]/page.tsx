import Link from "next/link";
import { customerName } from "@/lib/format";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { UUID } from "@/lib/format";
import { dateOf, minutesOfDay } from "@/lib/time";
import { SubmitButton } from "../../../submit-button";
import { BookingForm } from "../booking-form";
import { cancelBooking, openJobCard, updateBooking } from "../actions";
import { bookingMechanics, vehicleOption } from "../options";


export default async function BookingPage({ params, searchParams }: PageProps<"/bookings/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireStaff();
  const { saved } = await searchParams;

  const [{ data: b, error }, mechanics] = await Promise.all([
    supabase.from("bookings").select("*, customers(id, first_name, last_name, company_name)").eq("id", id).maybeSingle(),
    bookingMechanics(supabase),
  ]);
  if (error) throw error;
  if (!b) notFound();
  const vehicle = await vehicleOption(supabase, b.vehicle_id);

  const date = dateOf(b.starts_at);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/diary?date=${date}`} className="text-accent hover:underline">← Booking Diary</Link>
        <span className="text-muted">/</span>
        <span className="font-bold">{vehicle?.label || b.title || "Booking"}</span>
      </div>
      <section className="overflow-hidden rounded border border-line bg-panel">
        <h1 className="border-t-2 border-t-accent bg-panel-head px-4 py-2 text-lg font-bold">
          Booking{b.cancelled_at && <span className="ml-2 text-red-700">(cancelled)</span>}
        </h1>
        <BookingForm
          key={b.updated_at}
          action={updateBooking.bind(null, id)}
          updatedAt={b.updated_at}
          saved={saved === "1"}
          vehicle={vehicle}
          // A booking made from a customer page without a car keeps its customer when edited.
          customer={!b.vehicle_id && b.customers ? { id: b.customers.id, name: customerName(b.customers) } : null}
          mechanics={mechanics}
          submitLabel="Save changes"
          defaults={{
            vehicleId: b.vehicle_id ?? "",
            date,
            startMin: minutesOfDay(b.starts_at),
            duration: Math.round((Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60_000),
            staffId: b.staff_id ?? "",
            title: b.title ?? "",
            notes: b.notes ?? "",
          }}
        >
          {b.invoice_id ? (
            <Link href={`/jobs/${b.invoice_id}`} className="rounded border border-accent px-4 py-1.5 text-accent">
              Go to job card
            </Link>
          ) : (
            <SubmitButton pendingText="Opening…" formAction={openJobCard.bind(null, id)} className="rounded border border-accent px-4 py-1.5 text-accent">
              Open job card
            </SubmitButton>
          )}
          {!b.cancelled_at && (
            <SubmitButton pendingText="Cancelling…" formAction={cancelBooking.bind(null, id, date)} className="ml-auto rounded border border-red-300 px-4 py-1.5 text-red-700">
              Cancel booking
            </SubmitButton>
          )}
        </BookingForm>
      </section>
    </div>
  );
}
